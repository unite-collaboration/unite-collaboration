import { useCallback, useEffect, useState } from "react";
import { askRecorder, type KnownVoices, type VoicePerson } from "@/lib/recorder";

/** The voices this device recognizes, only for whoever is signed in here. */
export function useKnownVoices() {
  const [known, setKnown] = useState<KnownVoices>();
  const load = useCallback(async () => setKnown(await askRecorder("voices", {})), []);
  useEffect(() => void load(), [load]);
  return {
    known,
    turn: (isOn: boolean) => void askRecorder("recognize", { isOn }).then(load),
    forget: (person: VoicePerson) => void askRecorder("forgetVoice", { person }).then(load),
  };
}
