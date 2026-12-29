import { useEffect, useReducer, useSyncExternalStore } from "react";
import { askRecorder, canRecord, recorderState, watchRecorder } from "@/lib/recorder";

/** What the app records and understands at the moment. `undefined` in a browser. */
export function useRecorder() {
  const state = useSyncExternalStore(watchRecorder, recorderState, () => undefined);
  return canRecord() && state?.model.state !== "unsupported" ? state : undefined;
}

/** The recording of this meeting that goes on, or that is over but has no transcript yet. */
export function useLiveOf(meetingId: string) {
  const state = useRecorder();
  const { recording } = state ?? {};
  if (recording?.meetingId === meetingId) return { id: recording.id, isRunning: true };
  const over = [...(state?.waiting ?? []), ...(state?.done ?? [])].findLast(
    (each) => each.meetingId === meetingId && !("isGivenUp" in each && each.isGivenUp),
  );
  return over && { id: over.id, isRunning: false };
}

/** How long it has been recorded for, in seconds. */
export function useRecordedSeconds() {
  const state = useRecorder();
  const [, count] = useReducer((times: number) => times + 1, 0);
  const isRunning = state?.recording?.phase === "recording";
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(count, 1_000);
    return () => clearInterval(timer);
  }, [isRunning]);
  if (!state?.recording) return 0;
  const passed = isRunning ? (Date.now() - state.since) / 1_000 : 0;
  return state.recording.seconds + passed;
}

export const pauseRecording = () => void askRecorder("pause", {});
export const resumeRecording = () => void askRecorder("resume", {});
export const stopRecording = () => void askRecorder("stop", {});
export const discardRecording = () => void askRecorder("discard", {});
