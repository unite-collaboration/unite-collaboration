import { readRecording, readUtterance, UTTERANCES, type Utterance } from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { useState, useSyncExternalStore } from "react";
import { Map as YMap } from "yjs";
import { bringingInto, bringSound, isSound, watchBringing } from "@/lib/bring";
import { t } from "@/lib/i18n";
import { endOf } from "@/lib/recorded";
import { useAttendees } from "./use-attendees";
import { useRecorder } from "./use-recorder";
import { useClient } from "./use-sync";

/** Hours of talk are less than one of these. */
const MAX_BYTES = 10 * 1024 * 1024;

/** Some programs on Windows write two bytes for each letter, and say so at the beginning. */
async function textOf(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isWide = bytes[0] === 0xff && bytes[1] === 0xfe;
  return new TextDecoder(isWide ? "utf-16le" : "utf-8").decode(bytes);
}

/** The transcript of a meeting with what is in it already, or a new one. Close its body when done. */
export async function openTranscript(client: SyncClient, meetingId: string) {
  const [known] = client
    .list("transcript")
    .filter(({ data }) => data.meetingId === meetingId)
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1));
  const id = known?.id ?? (await client.create("transcript", { meetingId }));
  const body = await client.openBody("transcript", id);
  const list = body.doc.getArray<YMap<unknown>>(UTTERANCES);
  return { body, list, before: list.toArray().flatMap((entry) => readUtterance(entry) ?? []) };
}

/** Only the app understands recordings: a browser has no models, and sound never goes to the server. */
export const useTakesSound = () => useRecorder()?.skills?.includes("files") ?? false;

/** How far a recording is on its way into the app. */
export const useBringing = (meetingId: string) =>
  useSyncExternalStore(
    watchBringing,
    () => bringingInto(meetingId),
    () => undefined,
  );

/**
 * Adds to the transcript of a meeting from a file, a text or a recording. The file itself is not kept: what is corrected or
 * deleted in the transcript would still be in there.
 */
export function useAddTranscript({ id: meetingId, title }: { id: string; title: string }) {
  const takesSound = useTakesSound();
  const client = useClient();
  const attendees = useAttendees(meetingId);
  const [problem, setProblem] = useState("");

  async function read(file: File) {
    if (isSound(file)) {
      if (!takesSound) {
        return t("Only the app for Mac, iPhone and iPad makes a transcript out of a recording.");
      }
      void bringSound({ id: meetingId, title }, file);
      return "";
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
    const { body, list, before } = await openTranscript(client, meetingId);
    // Another part of the same meeting: its times go on where the first one ended, unless they do so already.
    const first = utterances.find(({ at }) => at !== null)?.at ?? 0;
    const end = endOf(before);
    const shift = first < end ? end : 0;
    list.push(
      utterances.map(
        ({ at, ...each }) =>
          new YMap<unknown>(Object.entries({ ...each, at: at === null ? null : at + shift })),
      ),
    );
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
