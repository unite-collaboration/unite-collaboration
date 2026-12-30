import { createHash } from "node:crypto";
import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import {
  type EntityDataByType,
  fitsMeeting,
  isFor,
  isOver,
  lastStartOf,
  MAX_STARTS_A_DAY,
  PREPARE_MINUTES,
  statusOf,
} from "@unite/contracts";
import { and, asc, count, eq, gt, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Subscription } from "rxjs";
import { findAgentOf } from "../agents/note-request.js";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  actor,
  attendee,
  automationCue,
  automationStart,
  entity,
  meeting,
  run,
  transcript,
} from "../database/schema.js";
import { tellOfFailed } from "../notifications/notify.js";
import { activeAutomations } from "../sync/automations.js";
import { readData } from "../sync/entity-tables.js";
import { lockFeed } from "../sync/feed.js";
import { dayOf } from "../sync/invoices.js";
import { SyncService } from "../sync/sync.service.js";

const PAUSE_MS = 30_000;
/** After a longer outage it is better to wait for the next time than to prepare a morning in the evening. */
const LATEST_HOURS = 6;
/** Whoever makes something mostly goes on writing for a while. A file is complete at once. */
const WRITING_SECONDS = 60;
const WRITING_AT_MOST_SECONDS = 600;
/** Somebody may still be recording, or go on after a break. */
const QUIET_MINUTES = 10;
/** Older ones were left alone on purpose, or come from elsewhere. */
const DEBRIEF_HOURS = 24;

type Active = Awaited<ReturnType<typeof activeAutomations>>[number];
interface Due {
  id: string;
  automation: Active;
  aboutId: string | null;
  /** Something somebody did, which is forgotten afterwards. */
  isCue?: boolean;
  causes?: string[];
}

/**
 * Starts automations by themselves, each in the name of whoever made it and with their Claude. What is due is worked out
 * from the database each time, and every start has an id that follows from its reason, so nothing is lost with a
 * restart, and nothing happens twice.
 */
@Injectable()
export class AutomationsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly loop = new Loop("Starting automations", () => this.startDue(), PAUSE_MS);
  private subscription: Subscription | undefined;

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
  ) {}

  onApplicationBootstrap() {
    this.subscription = this.sync.changes.subscribe(this.loop.wake);
    this.loop.wake();
  }

  async onApplicationShutdown() {
    this.subscription?.unsubscribe();
    await this.loop.stop();
  }

  /** Everything that is due at this moment. */
  async startDue(now = new Date()): Promise<boolean> {
    const due = [
      ...(await this.dueBySchedule(now)),
      ...(await this.dueBeforeMeetings(now)),
      ...(await this.dueAfterMeetings(now)),
      ...(await this.dueByCue(now)),
    ];
    if (!due.length) return false;
    const known = await this.db
      .select({ id: automationStart.id })
      .from(automationStart)
      .where(
        inArray(
          automationStart.id,
          due.map(({ id }) => id),
        ),
      );
    const done = new Set(known.map(({ id }) => id));
    for (const each of due) {
      if (!done.has(each.id)) await this.start(each);
      if (each.isCue) await this.db.delete(automationCue).where(eq(automationCue.id, each.id));
    }
    return false;
  }

  private async start({ id, automation, aboutId, causes = [] }: Due) {
    const { ownerId } = automation;
    const automationId = automation.entity.id;
    const isPossible = await this.db.transaction(async (tx) => {
      const [today] = await tx
        .select({ starts: count() })
        .from(automationStart)
        .where(
          and(
            eq(automationStart.ownerId, ownerId),
            gt(automationStart.at, sql`now() - interval '1 day'`),
          ),
        );
      return (today?.starts ?? 0) < MAX_STARTS_A_DAY && Boolean(await findAgentOf(tx, ownerId));
    });
    if (isPossible) {
      const data = { automationId, aboutId, byItself: true };
      // Refused if the last run is still going on: then this time is left out. Also if it is there already, because the
      // server stopped right after this.
      await this.sync.push(ownerId, [
        { id, op: "create", type: "run", entityId: id, data } as { id: string },
      ]);
    }
    await this.db.transaction(async (tx) => {
      await lockFeed(tx);
      const [noted] = await tx
        .insert(automationStart)
        .values({ id, ownerId, causes })
        .onConflictDoNothing()
        .returning();
      // Nobody should have to find out by what is missing.
      if (noted && !isPossible) await tellOfFailed(tx, automationId, ownerId);
    });
    if (!isPossible) this.sync.announce();
  }

  private active(...occasions: EntityDataByType["automation"]["occasion"][]) {
    return this.db.transaction((tx) => activeAutomations(tx, occasions));
  }

  private async dueBySchedule(now: Date): Promise<Due[]> {
    return (await this.active("schedule")).flatMap((each) => {
      const at = lastStartOf(each.automation, now);
      if (!at || at <= each.activeSince) return [];
      if (now.getTime() - at.getTime() > LATEST_HOURS * 3_600_000) return [];
      return [{ id: idOf(each.entity.id, at.toISOString()), automation: each, aboutId: null }];
    });
  }

  /** What somebody has made or moved on, as soon as they have stopped writing in it. */
  private async dueByCue(now: Date): Promise<Due[]> {
    const cues = await this.db
      .select({ cue: automationCue, about: entity })
      .from(automationCue)
      .innerJoin(entity, eq(entity.id, automationCue.aboutId))
      .orderBy(asc(automationCue.at));
    if (!cues.length) return [];
    const automations = new Map(
      (await this.active("on_create", "on_status")).map((each) => [each.entity.id, each]),
    );
    const due: Due[] = [];
    const over: string[] = [];
    for (const { cue, about } of cues) {
      const automation = automations.get(cue.automationId);
      const secondsSince = (at: Date) => (now.getTime() - at.getTime()) / 1_000;
      const isLate = secondsSince(cue.at) > LATEST_HOURS * 3_600;
      if (!automation || about.deletedAt || isLate || !(await this.isStill(automation, about))) {
        over.push(cue.id);
      } else if (
        about.type === "file" ||
        secondsSince(about.updatedAt) >= WRITING_SECONDS ||
        secondsSince(cue.at) >= WRITING_AT_MOST_SECONDS
      ) {
        due.push({ id: cue.id, automation, aboutId: about.id, isCue: true, causes: cue.causes });
      }
    }
    if (over.length) await this.db.delete(automationCue).where(inArray(automationCue.id, over));
    return due;
  }

  /** Somebody may have moved it back at once, or said where the file belongs. */
  private async isStill({ automation }: Active, { id, type }: typeof entity.$inferSelect) {
    const data = (await this.db.transaction((tx) => readData(tx, type, [id]))).get(id);
    if (!data || !isFor(automation, { type, data })) return false;
    if (type === "file" && "targetId" in data && data.targetId) return false;
    return automation.occasion === "on_create" || statusOf(type, data) === automation.reaches;
  }

  private async dueBeforeMeetings(now: Date): Promise<Due[]> {
    const automations = await this.active("before_meeting");
    if (!automations.length) return [];
    const soon = new Date(now.getTime() + PREPARE_MINUTES * 60_000);
    const meetings = await this.db
      .select({ meeting, by: personOfCreator })
      .from(meeting)
      .innerJoin(entity, eq(entity.id, meeting.id))
      .innerJoin(actor, eq(actor.id, entity.createdBy))
      .where(
        and(
          isNull(entity.deletedAt),
          eq(meeting.status, "created"),
          gt(meeting.startsAt, now.toISOString()),
          lte(meeting.startsAt, soon.toISOString()),
        ),
      );
    return this.forMeetings("before_meeting", meetings, automations);
  }

  private async dueAfterMeetings(now: Date): Promise<Due[]> {
    const automations = await this.active("after_meeting");
    if (!automations.length) return [];
    const said = alias(entity, "said");
    const found = await this.db
      .select({ meeting, by: personOfCreator, saidAt: said.updatedAt })
      .from(transcript)
      .innerJoin(said, eq(said.id, transcript.id))
      // Whoever has recorded it, before whoever has made the meeting.
      .innerJoin(actor, eq(actor.id, said.createdBy))
      .innerJoin(meeting, eq(meeting.id, transcript.meetingId))
      .innerJoin(entity, eq(entity.id, meeting.id))
      .where(
        and(
          isNull(entity.deletedAt),
          isNull(said.deletedAt),
          sql`${meeting.status} <> 'debriefed'`,
          lt(said.updatedAt, new Date(now.getTime() - QUIET_MINUTES * 60_000)),
          gt(said.updatedAt, new Date(now.getTime() - DEBRIEF_HOURS * 3_600_000)),
          // Without a word, there is nothing to work with.
          sql`exists (select from "body_update" where "body_update"."entity_id" = ${transcript.id})`,
        ),
      )
      .orderBy(asc(said.createdAt));
    const moment = { time: now.getTime(), today: dayOf(now) };
    const over = found.filter(
      ({ meeting }) => (!meeting.startsAt && !meeting.on) || isOver(meeting, moment),
    );
    return this.forMeetings("after_meeting", over, automations);
  }

  /** Each meeting for one person who takes part, with all that they have for it. */
  private async forMeetings(
    occasion: string,
    meetings: { meeting: typeof meeting.$inferSelect; by: string; saidAt?: Date }[],
    automations: Active[],
  ): Promise<Due[]> {
    if (!meetings.length) return [];
    const ids = meetings.map(({ meeting }) => meeting.id);
    const people = await this.db
      .select({ meetingId: attendee.meetingId, actorId: attendee.actorId })
      .from(attendee)
      .innerJoin(entity, eq(entity.id, attendee.id))
      .where(and(inArray(attendee.meetingId, ids), isNull(entity.deletedAt)))
      .orderBy(asc(entity.createdAt), asc(entity.id));
    // Somebody was faster and has started it by hand. Then the rest is for them as well.
    const started = await this.db
      .select({
        aboutId: run.aboutId,
        automationId: run.automationId,
        personId: entity.createdBy,
      })
      .from(run)
      .innerJoin(entity, eq(entity.id, run.id))
      .where(and(inArray(run.aboutId, ids), isNull(entity.deletedAt)))
      .orderBy(asc(entity.createdAt));
    const occasions = await this.occasionsOf(started.map(({ automationId }) => automationId));
    return meetings.flatMap(({ meeting, by, saidAt }) => {
      const before = started.filter(
        (each) => each.aboutId === meeting.id && occasions.get(each.automationId) === occasion,
      );
      const order = before[0]
        ? [before[0].personId]
        : [
            by,
            ...people
              .filter(({ meetingId }) => meetingId === meeting.id)
              .map(({ actorId }) => actorId),
          ];
      for (const person of order) {
        const found = automations.filter(
          ({ ownerId, automation, activeSince }) =>
            ownerId === person &&
            fitsMeeting(automation, meeting) &&
            (!saidAt || saidAt > activeSince),
        );
        if (!found.length) continue;
        return found
          .filter((each) => !before.some(({ automationId }) => automationId === each.entity.id))
          .map((each) => ({
            id: idOf(meeting.id, occasion, each.entity.id),
            automation: each,
            aboutId: meeting.id,
          }));
      }
      return [];
    });
  }

  private async occasionsOf(ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const { rows } = await this.db.execute<{ id: string; occasion: string }>(
      sql`select "id", "occasion" from "automation" where "id" = any(${sql.param(ids)}::uuid[])`,
    );
    return new Map(rows.map(({ id, occasion }) => [id, occasion]));
  }
}

const personOfCreator = sql<string>`coalesce(${actor.ownerId}, ${actor.id})`;

/** The same for the same reason, wherever and whenever it is worked out. */
export function idOf(...reason: string[]) {
  const hash = createHash("sha256").update(reason.join("\n")).digest("hex");
  const variant = ((Number.parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-${variant}${hash.slice(18, 20)}-${hash.slice(20, 32)}`;
}
