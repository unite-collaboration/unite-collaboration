import { MAX_UTTERANCE_LENGTH, type Utterance } from "./texts.js";

export type Said = Pick<Utterance, "at" | "speaker" | "text">;

const TIME = "(?:(\\d{1,2}):)?(\\d{1,3}):([0-5]\\d)(?:[.,]\\d{1,3})?";
/** Such as "Anna Berger", but not a whole sentence or an address. */
const NAME = "(\\p{L}[^:\\[\\]()<>\\d\\n]{0,59}(?:\\s\\d{1,2})?)";

const CUE = new RegExp(`^\\s*${TIME}\\s*-->`);
/** "[00:12] Anna: Hello", "00:12 Anna: Hello" or "[00:12] Hello" */
const TIME_FIRST = new RegExp(
  `^(?:\\[${TIME}\\]|\\(${TIME}\\)|${TIME})(?:\\s*[-–]?\\s+|$)(.*)$`,
  "u",
);
/** "Anna (00:12): Hello", "Anna [00:12]" or "Anna 00:12", with the text there or in the next line */
const NAME_AND_TIME = new RegExp(`^${NAME}\\s+[\\[(]?${TIME}[\\])]?\\s*(?::\\s*(.*))?$`, "u");
const NAME_FIRST = new RegExp(`^${NAME}:(?:\\s+(.*))?$`, "u");
const VOICE = /^<v(?:\.[^\s>]*)?\s+([^>]+)>/;
/** Captions cut sentences into pieces. After a break this long, the next piece stands on its own. */
const LONG_BREAK = 30;

const secondsOf = (hours = "0", minutes = "0", seconds = "0") =>
  Number(hours) * 3_600 + Number(minutes) * 60 + Number(seconds);

const MARKUP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": " ",
  "&lrm;": "",
  "&rlm;": "",
};
const withoutMarkup = (text: string) =>
  text
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (code) => MARKUP[code] ?? "");

function nameFirst(line: string): { speaker: string; text: string } | undefined {
  const match = NAME_FIRST.exec(line);
  // A name has few words. "What I wanted to say is this: …" is something that was said.
  if (!match?.[1] || match[1].trim().split(/\s+/).length > 4) return undefined;
  return { speaker: match[1].trim(), text: match[2] ?? "" };
}

/** Subtitles, as WebVTT or SubRip. */
function readCues(lines: readonly string[]): Said[] {
  const said: Said[] = [];
  let at: number | undefined;
  let isNew = false;
  for (const [index, line] of lines.entries()) {
    const time = CUE.exec(line);
    if (time) {
      at = secondsOf(time[1], time[2], time[3]);
      isNew = true;
      continue;
    }
    if (!line.trim()) {
      at = undefined;
      continue;
    }
    // Before the time of a cue is its name or number. Outside of cues are only remarks.
    if (at === undefined || CUE.test(lines[index + 1] ?? "")) continue;
    const voice = VOICE.exec(line)?.[1]?.trim();
    const text = withoutMarkup(line).trim();
    const named = voice ? { speaker: voice, text } : nameFirst(text);
    const last = said.at(-1);
    if (!isNew && !named && last) last.text = `${last.text} ${text}`.trim();
    else said.push({ at, speaker: named?.speaker ?? "", text: named?.text ?? text });
    isNew = false;
  }
  return joinPieces(said);
}

function joinPieces(pieces: readonly Said[]): Said[] {
  const said: Said[] = [];
  let lastAt = 0;
  for (const piece of pieces) {
    const last = said.at(-1);
    const isSame = last && (piece.speaker === last.speaker || !piece.speaker);
    const goesOn = isSame && !/[.!?…]["”“»]?$/.test(last.text);
    if (goesOn && (piece.at ?? 0) - lastAt < LONG_BREAK) {
      last.text = `${last.text} ${piece.text}`.trim();
    } else said.push({ ...piece });
    lastAt = piece.at ?? 0;
  }
  return said;
}

/** Text as people and programs write it down: who, perhaps when, and what. */
function readLines(lines: readonly string[]): Said[] {
  const said: Said[] = [];
  let hasHeads = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const head = headOf(line);
    const last = said.at(-1);
    if (head) said.push(head);
    // Below a name or a time, all that follows belongs to it.
    else if (hasHeads && last) last.text = `${last.text} ${line}`.trim();
    else said.push({ at: null, speaker: "", text: line });
    hasHeads ||= head !== undefined;
  }
  return said;
}

function headOf(line: string): Said | undefined {
  const both = NAME_AND_TIME.exec(line);
  if (both?.[1]) {
    const at = secondsOf(both[2], both[3], both[4]);
    return { at, speaker: both[1].trim(), text: both[5] ?? "" };
  }
  const time = TIME_FIRST.exec(line);
  if (time) {
    const [hours, minutes, seconds] = [1, 2, 3].map((n) => time[n] ?? time[n + 3] ?? time[n + 6]);
    const rest = time[10] ?? "";
    return { at: secondsOf(hours, minutes, seconds), speaker: "", text: rest, ...nameFirst(rest) };
  }
  const named = nameFirst(line);
  return named && { at: null, ...named };
}

/**
 * What was said, from a file another program made of a recording: WebVTT, SubRip or text with names and times.
 * Nothing if there is no text in it.
 */
export function readRecording(content: string): Said[] {
  // Whatever Postgres or a screen cannot show.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: these are the ones to take out
  const clean = content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufeff]/g, "");
  const lines = clean.split(/\r\n|\r|\n/);
  const isCues = /^\s*WEBVTT\b/.test(clean) || lines.some((line) => CUE.test(line));
  const said = isCues ? readCues(lines) : readLines(lines);
  return said.flatMap(({ text, ...rest }) => {
    const parts = text.trim().match(new RegExp(`[^]{1,${MAX_UTTERANCE_LENGTH}}`, "g")) ?? [];
    return parts.map((part) => ({ ...rest, text: part }));
  });
}
