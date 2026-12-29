import type { ReadVoice, SharedVoices } from "@unite/contracts";
import type { VoiceSteps } from "./shared-voices";

/** Somebody whose voice the app can recognize. Without an `id`, there is only a name. */
export interface VoicePerson {
  kind: "member" | "contact" | "name";
  id: string;
  name: string;
}

/** A key with others held down. `code` is what the system calls it, see `hotkeys.ts`. */
export interface Hotkey {
  code: number;
  alt: boolean;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
}

export type RecorderProblem =
  "notAllowed" | "noMicrophone" | "full" | "notUnderstood" | "unreadable" | "busy" | "failed";

export interface RecorderState {
  model: {
    state: "waiting" | "loading" | "ready" | "failed" | "unsupported";
    /** From 0 to 1. */
    progress: number;
  };
  recording?: {
    id: string;
    /** Empty if it was started from the lock screen: then the page finds a meeting for it. */
    meetingId: string;
    phase: "starting" | "recording" | "paused";
    seconds: number;
    isOnline: boolean;
    /** The computer plays something, but the app is not allowed to hear it. */
    isDeaf: boolean;
    isInterrupted: boolean;
  };
  /** Another account on this device records. */
  isBusy: boolean;
  /** Recorded, but not understood yet. */
  waiting: { id: string; meetingId: string; isGivenUp: boolean }[];
  done: { id: string; meetingId: string }[];
  problem?: RecorderProblem;
  /** Only on a Mac. */
  dictation?: { isOn: boolean; hotkey: Hotkey; isAllowed: boolean; isByHand?: boolean };
  /** An older app has none of them: `live` writes along, `files` takes recordings from elsewhere, `share` shares voices. */
  skills?: ("live" | "files" | "share")[];
  /** Whether voices are recognized at all, and the meetings in which they are not. */
  isRecognizing?: boolean;
  quiet?: string[];
}

/** A line of a meeting that still goes on. The transcript at the end is made anew, and better. */
export interface LiveLine {
  /** In seconds. */
  at: number;
  track: "room" | "others";
  /** Who of this track, once the app knows. */
  voice?: number;
  text: string;
  /** Somebody is still speaking, and the last words can change. */
  isOpen: boolean;
}

export interface LiveText {
  id: string;
  /** What never changes any more, without what the page has already. */
  settled: LiveLine[];
  open: LiveLine[];
  /** The app still catches up with what was said before. */
  isBehind: boolean;
}

/** What the app has understood. */
export interface Recorded {
  id: string;
  meetingId: string;
  title: string;
  /** In milliseconds. */
  startedAt: number;
  seconds: number;
  isOnline: boolean;
  /** `room` is what the microphone heard, `others` what the computer played. */
  voices: {
    key: `room-${number}` | `others-${number}`;
    person?: VoicePerson;
    /** What an earlier part of the same transcript calls this voice. */
    label?: string;
    seconds: number;
  }[];
  lines: { id: string; at: number; voice: string; text: string }[];
}

export interface KnownVoices {
  isOn: boolean;
  voices: { person: VoicePerson; lastHeard: number; seconds?: number; meetings?: number }[];
}

/** What a page can ask the app for, see `Desk.swift`. */
interface Asks {
  state: [object, RecorderState];
  start: [{ meetingId: string; title: string }, boolean];
  assign: [{ id: string; meetingId: string; title: string }, true];
  pause: [object, true];
  resume: [object, true];
  stop: [object, true];
  discard: [object, true];
  dismiss: [object, true];
  live: [{ after: number }, LiveText];
  /** A file goes over in pieces: first `bring`, then each `part`, then `brought`, which says what went wrong, or nothing. */
  bring: [{ meetingId: string; title: string; name: string; startedAt: number }, string];
  part: [{ id: string; data: string }, boolean];
  brought: [{ id: string }, RecorderProblem | ""];
  leave: [{ id: string }, true];
  retry: [{ id: string }, true];
  remove: [{ id: string }, true];
  load: [object, true];
  result: [{ id: string; people: VoicePerson[] }, Recorded];
  /** The transcript is written, and these are the names of its voices. */
  keep: [{ id: string; meetingId: string; labels: Record<string, string> }, boolean];
  /** `speaker` is what the transcript calls them. Without a person, the voice belongs to nobody again. */
  /** `label` is what the transcript calls it from now on. */
  learn: [{ meetingId: string; speaker: string; person?: VoicePerson; label?: string }, boolean];
  /** Which voices of a meeting nobody has a name for sound like somebody who is known. */
  matches: [
    { meetingId: string; people: VoicePerson[] },
    { speaker: string; person: VoicePerson }[],
  ];
  forgetMeeting: [{ meetingId: string }, true];
  voices: [object, KnownVoices];
  recognize: [{ isOn: boolean }, true];
  /** Nobody is recognized in this meeting. */
  quiet: [{ meetingId: string; isOn: boolean }, true];
  /** Compares the voices here with those of everybody. */
  exchange: [{ shared: SharedVoices & { prints: ReadVoice[]; rejected: string[] } }, VoiceSteps];
  forgetVoice: [{ person: VoicePerson }, true];
  forgetVoices: [object, true];
  forget: [object, true];
  dictation: [{ isOn?: boolean; hotkey?: Hotkey }, boolean];
  settings: [{ label: "microphone" | "system" | "typing" }, true];
}

interface RecorderWindow {
  webkit?: {
    messageHandlers?: { uniteRecorder?: { postMessage: (message: string) => Promise<string> } };
  };
}

const app = () => (globalThis as RecorderWindow).webkit?.messageHandlers?.uniteRecorder;

/** Only the apps for iOS and macOS can record. */
export const canRecord = () => app() !== undefined;

/** `undefined` if there is no app, or if it is older than this page and does not know the question. */
export async function askRecorder<Action extends keyof Asks>(
  action: Action,
  message: Asks[Action][0],
): Promise<Asks[Action][1] | undefined> {
  const answer = await app()
    ?.postMessage(JSON.stringify({ action, ...message }))
    .catch(() => undefined);
  return answer ? (JSON.parse(answer) ?? undefined) : undefined;
}

let state: (RecorderState & { since: number }) | undefined;
const listeners = new Set<() => void>();

function tell(next: RecorderState | undefined) {
  if (!next) return;
  state = { ...next, since: Date.now() };
  for (const listen of listeners) listen();
}

/** The app says by itself when something changes. */
export function watchRecorder(listen: () => void) {
  const first = listeners.size === 0;
  listeners.add(listen);
  if (first && canRecord()) {
    addEventListener("unite:recorder", onNews);
    void askRecorder("state", {}).then(tell);
  }
  return () => {
    listeners.delete(listen);
    if (!listeners.size) removeEventListener("unite:recorder", onNews);
  };
}

const onNews = (event: Event) => tell((event as CustomEvent<RecorderState>).detail);

/** `since` is when the app said so: from then on, the page counts the seconds by itself. */
export const recorderState = () => state;
