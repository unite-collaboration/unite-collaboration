import type { ReadVoice, SharedVoices, VoiceOwner } from "@unite/contracts";
import { request } from "./api";
import { askRecorder, recorderState } from "./recorder";

/** What the app says has to happen next, see `SharedVoices.swift`. */
export interface VoiceSteps {
  need: string[];
  forget: string[];
  add: { id: string; person: VoiceOwner }[];
}

let shared: SharedVoices | undefined;
const listeners = new Set<() => void>();
export const sharedVoices = () => shared;
export function watchSharedVoices(listen: () => void) {
  listeners.add(listen);
  return () => void listeners.delete(listen);
}

/** Enough for all voices there can be. */
const MAX_ROUNDS = 60;
let running: Promise<void> | undefined;
let isWanted = false;

/** Until the app and the server have the same voices. Without a connection, the next time will do. */
export function shareVoices(): Promise<void> {
  isWanted = true;
  running ??= (async () => {
    while (isWanted) {
      isWanted = false;
      await share().catch(() => {});
    }
  })().finally(() => {
    running = undefined;
  });
  return running;
}

async function share() {
  if (!recorderState()?.skills?.includes("share")) return;
  let prints: ReadVoice[] = [];
  let sent: VoiceSteps["add"] = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const now = await request<SharedVoices>("GET", "voices");
    // Not taken: they were deleted for good or have left, so their voice goes from here as well.
    const there = new Set(now.voices.map(({ id }) => id));
    for (const { person } of sent.filter(({ id }) => !there.has(id))) {
      await askRecorder("forgetVoice", { person: { ...person, name: "" } });
    }
    const steps = await askRecorder("exchange", { shared: { ...now, prints } });
    shared = now;
    for (const listen of listeners) listen();
    if (!steps) return;
    const { need, forget, add } = steps;
    if (!need.length && !forget.length && !add.length) return;
    if (forget.length) await request("POST", "voices/forget", { ids: forget });
    if (add.length) await request("POST", "voices", { voices: add });
    sent = add;
    prints = need.length ? await request<ReadVoice[]>("POST", "voices/read", { ids: need }) : [];
  }
}

export async function refuseVoice(person: VoiceOwner, isRefused: boolean) {
  await request("PUT", "voices/refusals", { person, isRefused });
  await shareVoices();
}
