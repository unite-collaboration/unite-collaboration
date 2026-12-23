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

/** Makes the list say this. Whatever stays the same keeps its id. Returns nothing if all of it does. */
export function replaceUtterances(
  doc: Y.Doc,
  said: readonly Omit<Utterance, "id">[],
): Uint8Array | undefined {
  const list = listOf(doc);
  const keyOf = ({ at, speaker, attendeeId, text }: Omit<Utterance, "id">) =>
    JSON.stringify([at, speaker, attendeeId, text]);
  const places = new Map<string, number[]>();
  for (const [index, entry] of list.toArray().entries()) {
    const known = readUtterance(entry);
    const key = known ? keyOf(known) : "";
    places.set(key, [...(places.get(key) ?? []), index]);
  }
  const before = Y.encodeStateVector(doc);
  let isChanged = false;
  doc.transact(() => {
    /** The first entry from before that is not dealt with yet, and by how much it has moved since. */
    let [next, moved] = [0, 0];
    const removeUntil = (end: number) => {
      if (end === next) return;
      list.delete(next + moved, end - next);
      moved -= end - next;
      next = end;
      isChanged = true;
    };
    const length = list.length;
    for (const each of said) {
      const same = places.get(keyOf(each))?.find((index) => index >= next);
      if (same === undefined) {
        const entry = new Y.Map<unknown>(Object.entries({ id: randomUUID(), ...each }));
        list.insert(next + moved, [entry]);
        moved++;
        isChanged = true;
      } else {
        removeUntil(same);
        next++;
      }
    }
    removeUntil(length);
  });
  return isChanged ? Y.encodeStateAsUpdate(doc, before) : undefined;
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
