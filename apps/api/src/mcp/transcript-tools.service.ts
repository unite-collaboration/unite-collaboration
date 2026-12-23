import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  datesSchema,
  type Entity,
  MAX_UTTERANCE_LENGTH,
  type Mutation,
  originSchema,
  type Utterance,
} from "@unite/contracts";
import { z } from "zod";
import { DocumentsService } from "../documents/documents.service.js";
import type { UtteranceChange } from "../documents/transcript.js";
import { PresenceService } from "../live/presence.service.js";
import { EntitiesService } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { cutPage, failure, json, splitFields } from "./answers.js";

const MAX_AT_ONCE = 500;
const id = z.uuid();
const meetingId = id.describe("The meeting");
const seconds = z.number().min(0).max(1e6);
const speaker = z.string().max(200);
const attendeeId = id
  .nullable()
  .describe("Who that is among the attendees of the meeting, by the id of the attendee");
const said = z.string().max(MAX_UTTERANCE_LENGTH);

const utteranceSchema = z.strictObject({
  at: seconds.nullable().default(null),
  speaker: speaker.default(""),
  attendeeId: attendeeId.default(null),
  text: said.min(1),
});
/** In a file, an attendee may be one of the same file. */
export const importedUtteranceSchema = utteranceSchema.extend({
  attendeeId: z.string().nullable().default(null),
});

/** Recordings are long, so they are never read by accident: only these tools show them. */
@Injectable()
export class TranscriptToolsService {
  constructor(
    private readonly sync: SyncService,
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
    private readonly presence: PresenceService,
  ) {}

  /** What `get` says instead of the transcript. */
  async describe(actor: Actor, meetingId: string) {
    const all = await this.read(actor, meetingId);
    if (!all.length) return {};
    const until = all.reduce((last, { at }) => Math.max(last, at ?? 0), 0);
    return { transcript: { utterances: all.length, ...(until && { until }) } };
  }

  addTools(server: McpServer, actor: Actor) {
    server.registerTool(
      "read_transcript",
      {
        description:
          "Read what was said in a meeting: all of it in parts, only a time range, or only what contains a word. Times are seconds since the beginning.",
        inputSchema: {
          meetingId,
          from: seconds.optional(),
          to: seconds.optional(),
          text: z.string().min(1).max(200).optional().describe("Only what contains this"),
          offset: z.int().nonnegative().default(0).describe("See nextOffset"),
        },
        annotations: { readOnlyHint: true },
      },
      async ({ meetingId, from, to, text, offset }) => {
        const meeting = await this.entities.get(actor, meetingId);
        if (meeting?.type !== "meeting") return failure("The meeting does not exist");
        const all = await this.read(actor, meetingId);
        const word = text?.toLowerCase();
        const found = all.filter(
          ({ at, text: words }) =>
            (from === undefined || (at !== null && at >= from)) &&
            (to === undefined || (at !== null && at <= to)) &&
            (word === undefined || words.toLowerCase().includes(word)),
        );
        const { page, ...rest } = cutPage(found, offset, lengthOf);
        const [transcript] = await this.transcriptsOf(actor, meetingId);
        return json({
          transcriptId: transcript?.id ?? null,
          total: all.length,
          found: found.length,
          utterances: page,
          ...rest,
        });
      },
    );
    server.registerTool(
      "append_transcript",
      {
        description: `Add what was said in a meeting to its transcript, up to ${MAX_AT_ONCE} utterances at once, in their order. Send a long one in parts, or as a file: see create_upload with purpose import. externalId and sourceUrl are those of the transcript, and importId counts with the first part.`,
        inputSchema: {
          meetingId,
          utterances: z.array(utteranceSchema).min(1).max(MAX_AT_ONCE),
          after: z
            .int()
            .nonnegative()
            .optional()
            .describe(
              "How many are there already. If that is not so, nothing is written, so that nothing gets in twice.",
            ),
          ...datesSchema.shape,
          ...originSchema.omit({ createdById: true }).shape,
        },
      },
      async ({ meetingId, utterances, after, ...rest }) => {
        const { dates, origin } = splitFields(rest);
        const meeting = await this.entities.get(actor, meetingId);
        if (meeting?.type !== "meeting" || meeting.deleted) {
          return failure("The meeting does not exist");
        }
        const known = await this.read(actor, meetingId);
        if (after !== undefined && after !== known.length) {
          return failure(`There are ${known.length} utterances. Nothing was written`);
        }
        const attendees = await this.attendeesOf(actor, meetingId);
        if (utterances.some((each) => each.attendeeId && !attendees.has(each.attendeeId))) {
          return failure("An attendeeId is not of this meeting. Nothing was written");
        }
        this.presence.touchAgent(actor, {
          entityId: meetingId,
          field: "transcript",
          activity: "editing",
        });
        let transcriptId = (await this.transcriptsOf(actor, meetingId)).at(-1)?.id;
        if (!transcriptId) {
          transcriptId = randomUUID();
          const change: Mutation = {
            id: randomUUID(),
            op: "create",
            type: "transcript",
            entityId: transcriptId,
            data: { meetingId },
            dates,
            // Unless something else is said, it came with the meeting.
            origin: { ...(meeting.importId && { importId: meeting.importId }), ...origin },
          };
          const [result] = await this.sync.push(actor.id, [change]);
          if (result?.status !== "applied") return failure(result?.reason ?? "Nothing was written");
        } else {
          const { importId: _, ...laterOrigin } = origin;
          if (Object.keys(laterOrigin).length) {
            const change = {
              id: randomUUID(),
              op: "update",
              type: "transcript",
              entityId: transcriptId,
              data: {},
              dates: { updatedAt: dates.updatedAt ?? new Date().toISOString() },
              origin: laterOrigin,
            } as Mutation;
            const [result] = await this.sync.push(actor.id, [change]);
            if (result?.status !== "applied") {
              return failure(result?.reason ?? "Nothing was written");
            }
          }
        }
        await this.documents.say(actor, transcriptId, utterances, dates);
        return json({ transcriptId, total: known.length + utterances.length });
      },
    );
    server.registerTool(
      "correct_transcript",
      {
        description:
          "Correct what a transcript says: single utterances, or who a speaker is, for everything they said at once. What was there before is gone for good, also from the history, so that something private can be replaced, for example by [private, left out]. To remove a whole transcript, delete it with its transcriptId.",
        inputSchema: {
          meetingId,
          utterances: z
            .array(
              z.strictObject({
                id: z.string().min(1).describe("From read_transcript"),
                at: seconds.nullable().optional(),
                speaker: speaker.optional(),
                attendeeId: attendeeId.optional(),
                text: said.optional(),
              }),
            )
            .max(MAX_AT_ONCE)
            .default([]),
          speakers: z
            .array(
              z.strictObject({
                from: speaker.describe("What they are called in the transcript now"),
                speaker: speaker.optional().describe("What they should be called"),
                attendeeId: attendeeId.optional(),
              }),
            )
            .max(100)
            .default([]),
        },
        annotations: { destructiveHint: true },
      },
      async ({ meetingId, utterances, speakers }) => {
        const attendees = await this.attendeesOf(actor, meetingId);
        const given = [...utterances, ...speakers].map((each) => each.attendeeId);
        if (given.some((each) => each && !attendees.has(each))) {
          return failure("An attendeeId is not of this meeting. Nothing was written");
        }
        const plans: { id: string; changes: UtteranceChange[] }[] = [];
        const missing = new Set(utterances.map((each) => each.id));
        for (const { id } of await this.transcriptsOf(actor, meetingId)) {
          const changes: UtteranceChange[] = [];
          for (const each of await this.documents.utterances(id)) {
            const { from: _, ...who } = speakers.find(({ from }) => from === each.speaker) ?? {};
            const own = utterances.find((change) => change.id === each.id);
            missing.delete(each.id);
            if (Object.keys(who).length || own) changes.push({ ...who, ...own, id: each.id });
          }
          if (changes.length) plans.push({ id, changes });
        }
        const [unknown] = missing;
        if (unknown) return failure(`There is no utterance ${unknown}. Nothing was written`);
        for (const { id, changes } of plans) await this.documents.correct(actor, id, changes);
        return json({ changed: plans.reduce((sum, { changes }) => sum + changes.length, 0) });
      },
    );
  }

  /** Usually one. Two devices that were offline may each have started one. */
  async transcriptsOf(actor: Actor, meetingId: string) {
    const all = (await this.entities.linkedTo(actor, "transcript", meetingId)) as Entity[];
    return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1));
  }

  private async read(actor: Actor, meetingId: string): Promise<Utterance[]> {
    const all: Utterance[] = [];
    for (const { id } of await this.transcriptsOf(actor, meetingId)) {
      all.push(...(await this.documents.utterances(id)));
    }
    return all;
  }

  async attendeesOf(actor: Actor, meetingId: string) {
    const all = await this.entities.linkedTo(actor, "attendee", meetingId);
    return new Set(all.map(({ id }) => id));
  }
}

const lengthOf = ({ text, speaker }: Utterance) => text.length + speaker.length + 60;
