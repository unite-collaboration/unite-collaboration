import { readRecording, UTTERANCES, type Utterance } from "@unite/contracts";
import { useState } from "react";
import { Map as YMap } from "yjs";
import { t } from "@/lib/i18n";
import { useAttendees } from "./use-attendees";
import { useClient } from "./use-sync";

/** Hours of talk are less than one of these. */
const MAX_BYTES = 10 * 1024 * 1024;

/** Some programs on Windows write two bytes for each letter, and say so at the beginning. */
async function textOf(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isWide = bytes[0] === 0xff && bytes[1] === 0xfe;
  return new TextDecoder(isWide ? "utf-16le" : "utf-8").decode(bytes);
}

/**
 * Makes the transcript of a meeting from a file. The file itself is not kept: what is corrected or deleted in the
 * transcript would still be in there.
 */
export function useAddTranscript(meetingId: string) {
  const client = useClient();
  const attendees = useAttendees(meetingId);
  const [problem, setProblem] = useState("");

  async function read(file: File) {
    if (/^(audio|video)\//.test(file.type)) {
      return t("unite cannot listen to recordings. Drop the text that was made of it.");
    }
    if (file.size > MAX_BYTES) return t("This file is too large for a transcript.");
    const content = await textOf(file);
    if (content.includes("\0"))
      return t("This is not a text. It has to be a .txt, .vtt or .srt file.");
    const said = readRecording(content);
    if (!said.length) return t("There is no text in this file.");
    const known = new Map(attendees.map(({ id, name }) => [name.toLowerCase(), id]));
    const utterances = said.map(
      (each): Utterance => ({
        id: crypto.randomUUID(),
        ...each,
        attendeeId: known.get(each.speaker.toLowerCase()) ?? null,
      }),
    );
    const id = await client.create("transcript", { meetingId });
    const body = await client.openBody("transcript", id);
    body.doc
      .getArray(UTTERANCES)
      .push(utterances.map((each) => new YMap<unknown>(Object.entries(each))));
    await body.flush();
    body.close();
    return "";
  }

  return {
    problem,
    add: async (file: File) =>
      setProblem(await read(file).catch(() => t("This file could not be read."))),
  };
}
