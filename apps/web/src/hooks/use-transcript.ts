import { readUtterance, UTTERANCES, type Utterance } from "@unite/contracts";
import type { Body } from "@unite/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as YMap } from "yjs";
import { askRecorder } from "@/lib/recorder";
import { leaveField, useList, useSync } from "./use-sync";

export type UtteranceChange = Partial<Omit<Utterance, "id">>;

const listOf = ({ doc }: Body) => doc.getArray<YMap<unknown>>(UTTERANCES);

/** Usually one. Two devices that were offline may each have begun one. */
function useTranscriptIds(meetingId: string) {
  return useList("transcript")
    .filter(({ data }) => data.meetingId === meetingId)
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1))
    .map(({ id }) => id);
}

export const useHasTranscript = (meetingId: string) => useTranscriptIds(meetingId).length > 0;

/**
 * What was said in a meeting. An utterance stays the same object as long as nobody changes it, so that only
 * the changed one of thousands is drawn again.
 */
export function useTranscript(meetingId: string) {
  const client = useSync();
  const { resets } = client;
  const ids = useTranscriptIds(meetingId).join();
  const bodies = useRef<Body[]>([]);
  const [utterances, setUtterances] = useState<Utterance[]>();

  // `resets`: what was opened before a reset is out of date
  useEffect(() => {
    let isActive = true;
    const known = new WeakMap<YMap<unknown>, Utterance>();
    const show = () => {
      const all = bodies.current.flatMap((body) => listOf(body).toArray());
      setUtterances(
        all.flatMap((entry) => {
          const said = known.get(entry) ?? readUtterance(entry);
          if (said) known.set(entry, said);
          return said ?? [];
        }),
      );
    };
    const opening = Promise.all(
      ids
        .split(",")
        .filter(Boolean)
        .map((id) => client.openBody("transcript", id)),
    );
    void opening.then((opened) => {
      if (!isActive) return;
      bodies.current = opened;
      for (const body of opened) {
        listOf(body).observeDeep((events) => {
          for (const { target } of events) known.delete(target as YMap<unknown>);
          show();
        });
      }
      show();
    });
    return () => {
      isActive = false;
      bodies.current = [];
      void opening.then((opened) => {
        for (const body of opened) body.close();
      });
    };
  }, [client, resets, ids]);

  /** Changes everything `applies` is true for, in one go. */
  const changeAll = useCallback(
    (applies: (utterance: Utterance) => boolean, changes: UtteranceChange) => {
      for (const body of bodies.current) {
        body.doc.transact(() => {
          for (const entry of listOf(body)) {
            const said = readUtterance(entry);
            if (!said || !applies(said)) continue;
            for (const [name, value] of Object.entries(changes)) entry.set(name, value);
          }
        });
      }
    },
    [],
  );

  return {
    utterances,
    change: useCallback(
      (id: string, changes: UtteranceChange) => changeAll((each) => each.id === id, changes),
      [changeAll],
    ),
    /** Several at once, such as everything somebody said. */
    changeMany: useCallback(
      (ids: ReadonlySet<string>, changes: UtteranceChange) =>
        changeAll(({ id }) => ids.has(id), changes),
      [changeAll],
    ),
    /** For good: what was said in confidence should not wait in the trash. */
    remove: async () => {
      for (const id of ids.split(",").filter(Boolean)) {
        await client.delete("transcript", id);
        await client.erase("transcript", id);
      }
      await askRecorder("forgetMeeting", { meetingId });
    },
    /** Tells others that somebody corrects it. */
    setEditing: useCallback(
      (isEditing: boolean) => {
        if (isEditing) {
          client.setFocus({ entityId: meetingId, field: "transcript", activity: "editing" });
        } else leaveField(client);
      },
      [client, meetingId],
    ),
  };
}
