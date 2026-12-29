import { displayName } from "@unite/contracts";
import { useMemo, useSyncExternalStore } from "react";
import { language, t } from "@/lib/i18n";
import { nameLines } from "@/lib/live";
import { askRecorder, type LiveLine, recorderState } from "@/lib/recorder";
import { rememberedActor } from "@/lib/session";
import { useSync } from "./use-sync";

interface Live {
  id: string;
  settled: readonly LiveLine[];
  open: readonly LiveLine[];
  isBehind: boolean;
}

let live: Live | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const PACE = 700;

/** The app writes along only for as long as somebody asks, so nobody asks from a page that is not in sight. */
async function ask() {
  if (document.visibilityState === "visible" && recorderState()?.recording) {
    const after = live?.settled.length ?? 0;
    const next = await askRecorder("live", { after });
    if (next && next.id === live?.id) {
      const settled = next.settled.length ? [...live.settled, ...next.settled] : live.settled;
      live = { ...next, settled };
      for (const listen of listeners) listen();
    } else if (next) {
      // Another recording: whatever was here belongs to the one before.
      live = { id: next.id, settled: after ? [] : next.settled, open: next.open, isBehind: true };
      for (const listen of listeners) listen();
    }
  }
  timer = listeners.size ? setTimeout(ask, PACE) : undefined;
}

function watch(listen: () => void) {
  listeners.add(listen);
  if (listeners.size === 1 && timer === undefined) timer = setTimeout(ask, 0);
  return () => void listeners.delete(listen);
}

/** What was said so far in this recording. It stays here until the transcript takes its place, and is never saved. */
export function useLiveTranscript(recordingId: string | undefined) {
  const { actors } = useSync();
  const text = useSyncExternalStore(watch, () => live);
  const mine = text?.id === recordingId ? text : undefined;
  const me = actors.find(({ id }) => id === rememberedActor()?.id);
  const name = me ? displayName(me, actors, language) : t("You");
  const lines = useMemo(
    () =>
      nameLines(mine ? [...mine.settled, ...mine.open] : [], {
        me: name,
        others: t("On the computer"),
        nameOfUnknown: (number) => t("Person {number}", { number }),
      }),
    [mine, name],
  );
  return { lines, isBehind: mine?.isBehind ?? false };
}
