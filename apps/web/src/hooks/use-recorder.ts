import { useEffect, useReducer, useSyncExternalStore } from "react";
import { askRecorder, canRecord, recorderState, watchRecorder } from "@/lib/recorder";

/** What the app records and understands at the moment. `undefined` in a browser. */
export function useRecorder() {
  const state = useSyncExternalStore(watchRecorder, recorderState, () => undefined);
  return canRecord() && state?.model.state !== "unsupported" ? state : undefined;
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
