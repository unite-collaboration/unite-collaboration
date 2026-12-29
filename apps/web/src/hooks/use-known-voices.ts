import { useCallback, useEffect, useState } from "react";
import { askRecorder, type KnownVoices, type VoicePerson } from "@/lib/recorder";
import { shareVoices } from "@/lib/shared-voices";
import { personOf } from "./use-recording";
import { useSharedVoices } from "./use-shared-voices";
import { useClient } from "./use-sync";

/** The voices this device recognizes, whoever has named them. */
export function useKnownVoices() {
  const client = useClient();
  const shared = useSharedVoices();
  const [known, setKnown] = useState<KnownVoices>();
  const load = useCallback(async () => setKnown(await askRecorder("voices", {})), []);
  // With `shared`, because it may have brought new ones.
  useEffect(() => void load(), [load, shared]);
  useEffect(() => void shareVoices(), []);

  /** By the name they have now. */
  const nameOf = ({ kind, id, name }: VoicePerson) =>
    personOf(client, kind === "member" ? { actorId: id } : { contactId: id })?.name ?? name;

  const tell = async (told: Promise<unknown>) => {
    await told;
    await load();
    await shareVoices();
  };
  return {
    shared,
    known,
    nameOf,
    turn: (isOn: boolean) => tell(askRecorder("recognize", { isOn })),
    forget: (person: VoicePerson) => tell(askRecorder("forgetVoice", { person })),
  };
}
