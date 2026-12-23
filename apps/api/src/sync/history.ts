import {
  type BlockChange,
  BODY_FIELD,
  type EntityData,
  type EntityVersion,
  type TextPart,
  type VersionChanges,
} from "@unite/contracts";
import { diffArrays, diffWordsWithSpace } from "diff";
import type * as Y from "yjs";
import type { entityVersion } from "../database/schema.js";
import { type BlockText, plainText, type Run, readBlocks } from "../documents/body.js";

/** After a break this long, the next change starts a new entry. */
const BREAK_MS = 10 * 60_000;
/** Long work gets an entry per hour, so that there are points to go back to. */
const LONGEST_ENTRY_MS = 60 * 60_000;

export type VersionRow = typeof entityVersion.$inferSelect;
type Changes = EntityVersion["changes"];

/**
 * Whether an update belongs to the newest entry of the history. Not if it replaces a field someone
 * else set in that entry: their value would be gone without a trace. In a body nothing gets replaced.
 */
export function joins(latest: VersionRow, actorId: string, fields: string[], now: Date) {
  const overrulesOthers = latest.changes.some(
    (change) =>
      change.actorId !== actorId &&
      change.fields.some((field) => field !== BODY_FIELD && fields.includes(field)),
  );
  return (
    latest.operation === "update" &&
    now.getTime() - latest.endedAt.getTime() < BREAK_MS &&
    now.getTime() - latest.startedAt.getTime() < LONGEST_ENTRY_MS &&
    !overrulesOthers
  );
}

export function addChange(changes: Changes, actorId: string, fields: string[]): Changes {
  const own = changes.find((change) => change.actorId === actorId);
  if (!own) return [...changes, { actorId, fields }];
  const all = [...new Set([...own.fields, ...fields])];
  return changes.map((change) => (change === own ? { actorId, fields: all } : change));
}

interface State {
  data: EntityData;
  body: Y.Doc;
}

export function compareVersions(
  before: State | undefined,
  after: State,
  authors: Map<number, string>,
): VersionChanges {
  const old = new Map(Object.entries(before?.data ?? {}));
  const fields = Object.entries(after.data)
    // As texts, because two lists that say the same are not the same.
    .map(([field, value]) => [field, String(old.get(field) ?? ""), String(value ?? "")] as const)
    .filter(([, before, now]) => before !== now)
    .map(([field, before, now]) => ({ field, parts: compareText(before, [{ text: now }]) }));
  const blocks = compareBlocks(
    before ? readBlocks(before.body) : [],
    readBlocks(after.body),
    authors,
  );
  return { fields, blocks };
}

function compareBlocks(
  before: BlockText[],
  after: BlockText[],
  authors: Map<number, string>,
): BlockChange[] {
  const oldBlocks = new Map(before.map((block) => [block.id, block]));
  const newBlocks = new Map(after.map((block) => [block.id, block]));
  const order = diffArrays(
    before.map(({ id }) => id),
    after.map(({ id }) => id),
  );
  const changes: BlockChange[] = [];
  for (const { value: ids, added, removed } of order) {
    for (const id of ids) {
      const [oldBlock, newBlock] = [oldBlocks.get(id), newBlocks.get(id)];
      if (removed) {
        // A block that was only moved shows up again at its new place.
        if (oldBlock && !newBlock) changes.push(removedBlock(oldBlock));
      } else if (newBlock) {
        const change = compareBlock(oldBlock, newBlock, authors);
        if (change) changes.push(change);
        else if (added) changes.push({ ...sameBlock(newBlock), kind: "moved" });
      }
    }
  }
  // Empty lines come and go while writing. Listing them would only distract.
  return changes.filter(({ parts }) => parts.some(({ text }) => text));
}

function sameBlock({ id, type, runs }: BlockText) {
  return { id, type, parts: [{ text: plainText(runs), kind: "same" as const }] };
}

function removedBlock({ id, type, runs }: BlockText): BlockChange {
  return { id, type, kind: "removed", parts: [{ text: plainText(runs), kind: "removed" }] };
}

function compareBlock(
  before: BlockText | undefined,
  after: BlockText,
  authors: Map<number, string>,
): BlockChange | undefined {
  const { id, type, runs } = after;
  if (before?.markup === after.markup) return undefined;
  const written = runs.map(({ text, client }: Run) => ({ text, actorId: authors.get(client) }));
  const parts = compareText(before ? plainText(before.runs) : "", written);
  if (!before) return { id, type, kind: "added", parts };
  const kind = parts.some((part) => part.kind !== "same") ? "changed" : "formatted";
  return { id, type, kind, parts };
}

/** Compares word by word. What was added is split where its author changes. */
function compareText(
  before: string,
  after: { text: string; actorId?: string | undefined }[],
): TextPart[] {
  const parts: TextPart[] = [];
  let position = 0;
  for (const { value: text, added, removed } of diffWordsWithSpace(before, plainText(after))) {
    if (removed) {
      parts.push({ text, kind: "removed" });
      continue;
    }
    if (added) parts.push(...slice(after, position, position + text.length));
    else parts.push({ text, kind: "same" });
    position += text.length;
  }
  return parts;
}

function slice(
  runs: { text: string; actorId?: string | undefined }[],
  from: number,
  to: number,
): TextPart[] {
  const parts: TextPart[] = [];
  let start = 0;
  for (const { text, actorId } of runs) {
    const piece = text.slice(Math.max(from - start, 0), Math.max(to - start, 0));
    if (piece) {
      const last = parts.at(-1);
      if (last && last.actorId === actorId) last.text += piece;
      else parts.push({ text: piece, kind: "added", ...(actorId && { actorId }) });
    }
    start += text.length;
  }
  return parts;
}
