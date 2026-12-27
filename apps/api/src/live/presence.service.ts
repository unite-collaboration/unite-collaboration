import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import type { Actor, Focus, LiveMessage, Presence } from "@unite/contracts";
import { eq } from "drizzle-orm";
import { Subject } from "rxjs";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { entity } from "../database/schema.js";
import { isAmong, viewersOf } from "../sync/visibility.js";

/** Agents call in instead of staying connected, so they count as present for a while. */
const AGENT_PRESENCE_MS = 2 * 60_000;
/** What it does next may be about something else, and says so only if it is a record: a search does not. */
const AGENT_FOCUS_MS = 60_000;
/** An agent goes from one record to the next within moments, and would flicker. */
const AGENT_STAY_MS = 1_000;
/** An agent's edit takes milliseconds. People should still get to see where it happened. */
const AGENT_EDITING_MS = 5_000;

interface Session {
  presence: Presence;
  /** People who may know what this session looks at, or null for everybody. */
  viewers: Set<string> | null;
  /** Counts the moves, to notice when a newer one was faster. */
  moves: number;
}

type Move = Extract<LiveMessage, { event: "moved" | "left" }>;
/** Without what the reader must not know: then somebody is simply here. */
const shownTo = (reader: Actor, { presence, viewers }: Pick<Session, "presence" | "viewers">) =>
  isAmong(viewers, reader) ? presence : { ...presence, focus: null };

@Injectable()
export class PresenceService implements OnApplicationShutdown {
  private readonly sessions = new Map<string, Session>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  /** Where each agent was seen last, and since when. */
  private readonly agents = new Map<string, { at: number; focus: Focus }>();
  /** Emits functions that say what a certain reader gets to see of a change. */
  private readonly changed = new Subject<(reader: Actor) => Move>();
  readonly changes = this.changed.asObservable();

  constructor(@InjectDatabase() private readonly db: Database) {}

  list(reader: Actor): Presence[] {
    return [...this.sessions.values()].map((session) => shownTo(reader, session));
  }

  enter(sessionId: string, actor: Actor) {
    const presence = { sessionId, actorId: actor.id, focus: null, place: null };
    this.set({ presence, viewers: null, moves: 0 });
  }

  async focus(sessionId: string, actor: Actor, focus: Focus | null) {
    const before = this.sessions.get(sessionId);
    if (!before) return;
    const moves = before.moves + 1;
    this.sessions.set(sessionId, { ...before, moves });
    const { viewers } = await this.placeOf(before, focus);
    const session = this.sessions.get(sessionId);
    if (session?.moves !== moves) return;
    const presence = { ...session.presence, focus: isAmong(viewers, actor) ? focus : null };
    this.set({ presence, viewers, moves });
  }

  /** Which part of the app somebody has open. Everybody may know that, because it names no record. */
  place(sessionId: string, place: string | null) {
    const session = this.sessions.get(sessionId);
    if (!session || session.presence.place === place) return;
    this.set({ ...session, presence: { ...session.presence, place } });
  }

  leave(sessionId: string) {
    this.agents.delete(sessionId);
    if (this.sessions.delete(sessionId)) {
      this.changed.next(() => ({ event: "left", data: { sessionId } }));
    }
  }

  /** Keeps an agent present, and moves its focus if one is given. */
  touchAgent(actor: Actor, focus?: Focus) {
    const sessionId = `agent:${actor.id}`;
    if (!this.sessions.has(sessionId)) this.enter(sessionId, actor);
    if (focus) this.moveAgent(sessionId, actor, focus);
    this.later(sessionId, AGENT_PRESENCE_MS, () => this.leave(sessionId));
  }

  /** Not faster than people can see it. Of what an agent does in between, only the last counts. */
  private moveAgent(sessionId: string, actor: Actor, focus: Focus) {
    const last = this.agents.get(sessionId);
    const isSame = last?.focus.entityId === focus.entityId && last.focus.field === focus.field;
    const wait = !last || isSame ? 0 : last.at + AGENT_STAY_MS - Date.now();
    const move = () => {
      this.agents.set(sessionId, { at: isSame ? last.at : Date.now(), focus });
      void this.focus(sessionId, actor, focus);
      this.later(`${sessionId}:focus`, AGENT_FOCUS_MS, () => {
        this.agents.delete(sessionId);
        void this.focus(sessionId, actor, null);
      });
      if (focus.activity !== "editing") return;
      this.later(`${sessionId}:editing`, AGENT_EDITING_MS, () => {
        if (this.sessions.get(sessionId)?.presence.focus === focus) {
          void this.focus(sessionId, actor, { ...focus, activity: "viewing" });
        }
      });
    };
    // Also takes the place of a move that was still waiting.
    this.later(`${sessionId}:move`, Math.max(0, wait), wait > 0 ? move : () => {});
    if (wait <= 0) move();
  }

  onApplicationShutdown() {
    for (const timer of this.timers.values()) clearTimeout(timer);
  }

  /** Replaces the timer of the same name. */
  private later(name: string, delay: number, run: () => void) {
    clearTimeout(this.timers.get(name));
    this.timers.set(name, setTimeout(run, delay).unref());
  }

  /**
   * Who may know that somebody is there. An audience never changes, so a cursor that moves within
   * something public needs no further look.
   */
  private async placeOf(before: Session, focus: Focus | null): Promise<Pick<Session, "viewers">> {
    if (!focus) return { viewers: null };
    const isSame = before.presence.focus?.entityId === focus.entityId;
    if (isSame && before.viewers === null) return { viewers: null };
    try {
      const [found] = await this.db.select().from(entity).where(eq(entity.id, focus.entityId));
      // Nobody knows it yet. The device tells its place again once it has sent it.
      if (!found) return { viewers: new Set() };
      return { viewers: await viewersOf(this.db, found.audience) };
    } catch {
      return { viewers: new Set() };
    }
  }

  private set(session: Session) {
    this.sessions.set(session.presence.sessionId, session);
    this.changed.next((reader) => ({ event: "moved", data: shownTo(reader, session) }));
  }
}
