import { askRecorder, type RecorderProblem } from "./recorder";

/** On its way into the app. `share` is from 0 to 1, and 1 while the app reads the file. */
export interface Bringing {
  share: number;
  problem?: RecorderProblem;
}

const sounds = /\.(aac|aiff?|amr|caf|flac|m4[abv]|mov|mp3|mp4|mpe?g|oga|ogg|opus|wav|webm|wma)$/i;

/** Something people were recorded in, also as a video. Some systems do not know the type of a file. */
export const isSound = ({ name, type }: Pick<File, "name" | "type">) =>
  /^(audio|video)\//.test(type) || sounds.test(name);

/** WebKit, and with it the app, says only when something is dropped what it is. Until then it may be a recording. */
export function mayHoldSound(data: Pick<DataTransfer, "items" | "types">) {
  const files = [...data.items].filter(({ kind }) => kind === "file");
  if (files.every(({ type }) => !type)) return data.types.includes("Files");
  return files.some(({ type }) => /^(audio|video)\//.test(type));
}

const all = new Map<string, Bringing>();
const listeners = new Set<() => void>();

/** Goes on wherever somebody goes meanwhile: a long recording takes a moment. */
export const bringingInto = (meetingId: string) => all.get(meetingId);

export function watchBringing(listen: () => void) {
  listeners.add(listen);
  return () => void listeners.delete(listen);
}

function tell(meetingId: string, bringing: Bringing | undefined) {
  if (bringing) all.set(meetingId, bringing);
  else all.delete(meetingId);
  for (const listen of listeners) listen();
}

export const dismissBringing = (meetingId: string) => tell(meetingId, undefined);

const PIECE = 3 * 512 * 1024;

const base64Of = (piece: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(piece);
  });

/** Hands a recording over to the app, which makes a transcript out of it as if it had recorded it. */
export async function bringSound(meeting: { id: string; title: string }, file: File) {
  if (all.has(meeting.id) && !all.get(meeting.id)?.problem) return;
  tell(meeting.id, { share: 0 });
  const id = await askRecorder("bring", {
    meetingId: meeting.id,
    title: meeting.title,
    name: file.name,
    startedAt: file.lastModified,
  });
  if (!id) return tell(meeting.id, { share: 0, problem: "failed" });
  try {
    for (let start = 0; start < file.size; start += PIECE) {
      const data = await base64Of(file.slice(start, start + PIECE));
      // The app says at the end why it did not take it.
      if (!(await askRecorder("part", { id, data }))) break;
      tell(meeting.id, { share: Math.min(1, (start + PIECE) / file.size) });
    }
    const problem = await askRecorder("brought", { id });
    tell(meeting.id, problem === "" ? undefined : { share: 1, problem: problem ?? "failed" });
  } catch {
    void askRecorder("leave", { id });
    tell(meeting.id, { share: 0, problem: "unreadable" });
  }
}
