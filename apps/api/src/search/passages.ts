/** About 300 words: enough to be about something, and short enough to be about one thing. */
const LENGTH = 1_800;
const OVERLAP = 200;
/** A long book. What comes after that is not searched. */
const MAX_PASSAGES = 1_000;

/** Cuts a text into passages that overlap a little. At least one, even if there is no text. */
export function toPassages(text: string): string[] {
  const passages: string[] = [];
  let start = 0;
  while (passages.length < MAX_PASSAGES) {
    const end = start + LENGTH;
    if (end >= text.length) {
      passages.push(text.slice(start).trim());
      break;
    }
    const cut = lastBreak(text, start + LENGTH / 2, end);
    passages.push(text.slice(start, cut).trim());
    start = lastBreak(text, cut - OVERLAP, cut - OVERLAP / 2);
  }
  return passages;
}

/** The best place to cut in a range: after a paragraph, else a sentence, else a word. */
function lastBreak(text: string, from: number, to: number) {
  const range = text.slice(from, to);
  for (const mark of ["\n\n", "\n", ". ", " "]) {
    const index = range.lastIndexOf(mark);
    if (index > 0) return from + index + mark.length;
  }
  return to;
}
