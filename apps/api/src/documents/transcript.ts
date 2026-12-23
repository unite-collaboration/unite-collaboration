import { randomUUID } from "node:crypto";
import { readUtterance, UTTERANCES, type Utterance } from "@unite/contracts";
import * as Y from "yjs";

const listOf = (doc: Y.Doc) => doc.getArray<Y.Map<unknown>>(UTTERANCES);

export const readUtterances = (doc: Y.Doc): Utterance[] =>
  listOf(doc)
    .toArray()
    .flatMap((entry) => readUtterance(entry) ?? []);

/** Adds what was said at the end, and returns the update that does it. */
export function appendUtterances(doc: Y.Doc, said: Omit<Utterance, "id">[]): Uint8Array {
  const before = Y.encodeStateVector(doc);
  const entries = said.map(
    (each) => new Y.Map<unknown>(Object.entries({ id: randomUUID(), ...each })),
  );
  listOf(doc).push(entries);
  return Y.encodeStateAsUpdate(doc, before);
}

/** What to change about an utterance. Whatever is left out stays. */
export type UtteranceChange = { id: string } & {
  [Field in Exclude<keyof Utterance, "id">]?: Utterance[Field] | undefined;
};

/** Changes single utterances. Returns nothing if one of them does not exist. */
export function changeUtterances(
  doc: Y.Doc,
  changes: readonly UtteranceChange[],
): Uint8Array | undefined {
  const before = Y.encodeStateVector(doc);
  const byId = new Map(
    listOf(doc)
      .toArray()
      .map((entry) => [entry.get("id"), entry]),
  );
  if (changes.some(({ id }) => !byId.has(id))) return undefined;
  doc.transact(() => {
    for (const { id, ...fields } of changes) {
      for (const [name, value] of Object.entries(fields)) {
        if (value !== undefined) byId.get(id)?.set(name, value);
      }
    }
  });
  return Y.encodeStateAsUpdate(doc, before);
}
