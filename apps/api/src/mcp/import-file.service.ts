import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Actor, type EntityType, relations } from "@unite/contracts";
import { z } from "zod";
import { DocumentsService } from "../documents/documents.service.js";
import { EntitiesService, type KnownEntity } from "../sync/entities.service.js";
import {
  datesOfText,
  isText,
  nameOf,
  newRecordSchema,
  RecordWriter,
  type Result,
  type Texts,
  withIds,
  withMentions,
} from "./record-writer.service.js";
import { importedUtteranceSchema, TranscriptToolsService } from "./transcript-tools.service.js";

const lineSchema = newRecordSchema.extend({
  utterances: z.array(importedUtteranceSchema).optional().describe("Only of a transcript"),
});
/** More would not help anybody to find out what is wrong. */
const MAX_ERRORS = 200;

export interface ImportResult {
  importId: string;
  created: number;
  updated: number;
  errors: { line: number; externalId?: string; error: string }[];
  /** How many more lines were refused. */
  moreErrors?: number;
}

interface Planned {
  line: number;
  /** What others call it in the file. */
  names: string[];
  type: EntityType;
  data: Record<string, unknown>;
  texts: Texts;
  utterances: z.infer<typeof importedUtteranceSchema>[] | undefined;
  externalId: string | undefined;
  before: KnownEntity | undefined;
  entityId: string;
}

/**
 * Takes in a file with one record in each line. First come all records, each after those it points to, then
 * their texts, which may mention any of them. A line that is refused does not hold up the others.
 */
@Injectable()
export class ImportFileService {
  constructor(
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
    private readonly writer: RecordWriter,
    private readonly transcripts: TranscriptToolsService,
  ) {}

  async run(
    actor: Actor,
    content: string,
    importId: string,
    /** Called before each step. The import ends when it throws. */
    onProgress: (done: number, total: number) => Promise<void>,
  ): Promise<ImportResult> {
    const errors = new Map<number, { externalId?: string; error: string }>();
    const refuse = (line: number, error: string, externalId?: string) => {
      if (!errors.has(line)) errors.set(line, { ...(externalId && { externalId }), error });
    };
    const ids = new Map<string, string>();
    const planned = await this.plan(actor, content, ids, refuse);
    await this.writer.addEarlier(actor, planned, ids);

    const count = { created: 0, updated: 0 };
    // Each record is one step, and its text another one.
    const total = 2 * planned.length;
    let done = 0;
    const written: (Planned & { result: Result })[] = [];
    const later: { each: Planned; links: Record<string, unknown> }[] = [];
    const valuesOf = (data: Record<string, unknown>): Record<string, unknown> => ({
      importId,
      ...withIds(data, ids),
    });
    for (const { each, postponed } of inOrder(planned)) {
      const { line, type, data, externalId, before, entityId } = each;
      await onProgress(done++, total);
      const unknown = unknownIn(data, ids);
      if (unknown) {
        refuse(line, `Nothing has the externalId "${unknown}"`, externalId);
        continue;
      }
      const isLater = ([name]: [string, unknown]) => postponed.includes(name);
      const entries = Object.entries(data);
      const values = valuesOf(Object.fromEntries(entries.filter((entry) => !isLater(entry))));
      const problem = type === "transcript" && !before && (await this.isTaken(actor, values));
      const result = problem
        ? { error: problem }
        : before
          ? await this.writer.renew(actor, type, before, values, {})
          : await this.writer.create(actor, type, entityId, values, {});
      if (result.error) {
        refuse(line, result.error, externalId);
        continue;
      }
      count[result.done ?? "created"]++;
      written.push({ ...each, result });
      if (postponed.length) {
        later.push({ each, links: Object.fromEntries(entries.filter(isLater)) });
      }
    }
    for (const { each, links } of later) {
      await onProgress(done, total);
      const entity = await this.entities.get(actor, each.entityId);
      const { error } = entity
        ? await this.writer.change(actor, entity, withIds(links, ids), {})
        : { error: "The record does not exist" };
      if (error) refuse(each.line, error, each.externalId);
    }
    done = planned.length;
    for (const { line, type, data, texts, utterances, externalId, entityId } of written) {
      await onProgress(done++, total);
      const dates = datesOfText({ importId, ...data });
      const error = utterances
        ? await this.transcribe(actor, entityId, valuesOf(data).meetingId, utterances, ids, dates)
        : await this.writer.fill(actor, type, entityId, withMentions(texts, ids), dates);
      if (error) refuse(line, error, externalId);
    }

    const all = [...errors].sort(([a], [b]) => a - b).map(([line, each]) => ({ line, ...each }));
    return {
      importId,
      ...count,
      errors: all.slice(0, MAX_ERRORS),
      ...(all.length > MAX_ERRORS && { moreErrors: all.length - MAX_ERRORS }),
    };
  }

  /** Reads all lines, and gives each record its id, so that the others can point to it. */
  private async plan(
    actor: Actor,
    content: string,
    ids: Map<string, string>,
    refuse: (line: number, error: string, externalId?: string) => void,
  ) {
    const records = content.split("\n").flatMap((text, index) => {
      const line = index + 1;
      if (!text.trim()) return [];
      const parsed = lineSchema.safeParse(readJson(text));
      if (!parsed.success) {
        refuse(line, z.prettifyError(parsed.error));
        return [];
      }
      if (parsed.data.utterances && parsed.data.type !== "transcript") {
        refuse(line, "Only a transcript has utterances");
        return [];
      }
      return [{ line, ...parsed.data }];
    });
    const names = records.map(({ data }) => nameOf(data)).filter(isText);
    const known = await this.entities.byExternalId(actor, names);
    return records.flatMap(({ line, ref, type, data, utterances, ...texts }): Planned[] => {
      const externalId = nameOf(data);
      const names = [...new Set([ref, externalId].filter(isText))];
      const taken = names.find((name) => ids.has(name));
      if (taken) {
        refuse(line, `A line above has the same ref or externalId "${taken}"`, externalId);
        return [];
      }
      const before = externalId ? known.get(externalId) : undefined;
      const entityId = before?.id ?? randomUUID();
      for (const name of names) ids.set(name, entityId);
      return [{ line, names, type, data, texts, utterances, externalId, before, entityId }];
    });
  }

  /** A second transcript of a meeting would be shown after the first, as if everything was said twice. */
  private async isTaken(actor: Actor, { meetingId }: Record<string, unknown>) {
    if (!z.uuid().safeParse(meetingId).success) return undefined;
    const [there] = await this.transcripts.transcriptsOf(actor, meetingId as string);
    return (
      there &&
      `This meeting already has a transcript, ${there.id}. Give that one this externalId with update_transcript, or delete it`
    );
  }

  /** Returns what went wrong. */
  private async transcribe(
    actor: Actor,
    transcriptId: string,
    meetingId: unknown,
    utterances: z.infer<typeof importedUtteranceSchema>[],
    ids: ReadonlyMap<string, string>,
    dates: ReturnType<typeof datesOfText>,
  ) {
    const attendees = await this.transcripts.attendeesOf(actor, String(meetingId));
    const said = utterances.map((each) => ({
      ...each,
      attendeeId: withIds({ attendeeId: each.attendeeId }, ids).attendeeId as string | null,
    }));
    const stranger = said.find(({ attendeeId }) => attendeeId && !attendees.has(attendeeId));
    if (stranger) {
      return `The transcript is there, but empty: the attendeeId ${stranger.attendeeId} is not of this meeting`;
    }
    try {
      await this.documents.transcribe(actor, transcriptId, said, dates);
      return undefined;
    } catch (error) {
      // One that is refused does not hold up the others.
      return error instanceof Error ? error.message : "Nothing was written";
    }
  }
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Refused with a message that says what is expected.
    return undefined;
  }
}

/** What a field that is a link points to in the same import. */
const targetOf = (value: unknown) =>
  isText(value) && value.startsWith("$") ? value.slice(1) : undefined;

const unknownIn = (data: Record<string, unknown>, ids: ReadonlyMap<string, string>) =>
  Object.entries(data)
    .filter(([field]) => field.endsWith("Id") && field !== "externalId")
    .map(([, value]) => targetOf(value))
    .find((name) => name !== undefined && !ids.has(name));

/**
 * Each record after those it points to, and otherwise in the order of the file. If two point to each other,
 * one of them has to be there first: what it points to with is `postponed`.
 */
function inOrder(planned: readonly Planned[]) {
  const byName = new Map<string, Planned>();
  for (const each of planned) for (const name of each.names) byName.set(name, each);
  const state = new Map<Planned, "open" | "done">();
  const ordered: { each: Planned; postponed: string[] }[] = [];
  const linksOf = ({ type, data }: Planned) =>
    Object.keys(relations[type]).flatMap((field) => {
      const target = byName.get(targetOf(data[field]) ?? "");
      return target ? [{ field, target }] : [];
    });
  for (const first of planned) {
    // By hand and not by recursion, as a chain can be as long as the file.
    const stack = [{ each: first, links: linksOf(first), postponed: [] as string[] }];
    if (state.has(first)) continue;
    state.set(first, "open");
    for (let top = stack.at(-1); top; top = stack.at(-1)) {
      const link = top.links.pop();
      if (!link) {
        state.set(top.each, "done");
        ordered.push({ each: top.each, postponed: top.postponed });
        stack.pop();
      } else if (state.get(link.target) === "open") {
        top.postponed.push(link.field);
      } else if (!state.has(link.target)) {
        state.set(link.target, "open");
        stack.push({ each: link.target, links: linksOf(link.target), postponed: [] });
      }
    }
  }
  return ordered;
}
