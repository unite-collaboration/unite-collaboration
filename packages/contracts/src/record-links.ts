/**
 * Records named in what people write to each other. Those texts have no blocks, so a record is a link with its id, written the
 * way agents write it in every text: `[Title](unite:task/<id>)`. The title is only what it was called at that time.
 */
export interface RecordLink {
  type: string;
  id: string;
  title: string;
}

export interface FoundRecordLink extends RecordLink {
  start: number;
  end: number;
}

const LINK =
  /\[((?:\\.|[^\\\]\n])*)\]\(unite:([a-z_]+)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\)/gi;

export function findRecordLinks(text: string): FoundRecordLink[] {
  return [...text.matchAll(LINK)].map(([all, title = "", type = "", id = ""], position, found) => {
    const start = found[position]?.index ?? 0;
    return { start, end: start + all.length, type, id, title: title.replace(/\\(.)/g, "$1") };
  });
}

export const writeRecordLink = ({ type, id, title }: RecordLink) =>
  `[${title.replace(/[\\[\]]/g, "\\$&")}](unite:${type}/${id})`;

/** The same text with something else in the place of each link. */
function replaceLinks(text: string, write: (link: FoundRecordLink) => string) {
  let end = 0;
  let written = "";
  for (const link of findRecordLinks(text)) {
    written += text.slice(end, link.start) + write(link);
    end = link.end;
  }
  return written + text.slice(end);
}

/** For where there is only room for words, such as the first line of a message. */
export const inWords = (text: string) => replaceLinks(text, ({ title }) => title);

/** What somebody writes in a field without links: `@Title`. */
export const toFieldText = (text: string) => replaceLinks(text, ({ title }) => `@${title}`);

/** Back from the field. `named` are the records that were chosen there, in this order if several have the same title. */
export function fromFieldText(text: string, named: readonly RecordLink[]): string {
  const titles = [...new Set(named.map(({ title }) => title))].sort((a, b) => b.length - a.length);
  const uses = new Map<string, number>();
  let written = "";
  let end = 0;
  for (const { index } of text.matchAll(/(?<![\p{L}\p{N}_@.])@/gu)) {
    // Inside of a title that was just read.
    if (index < end) continue;
    const title = titles.find(
      (each) =>
        text.startsWith(each, index + 1) &&
        !/^[\p{L}\p{N}_]/u.test(text.slice(index + 1 + each.length)),
    );
    if (title === undefined) continue;
    const candidates = named.filter((each) => each.title === title);
    const use = uses.get(title) ?? 0;
    uses.set(title, use + 1);
    const link = candidates[Math.min(use, candidates.length - 1)];
    if (!link) continue;
    written += text.slice(end, index) + writeRecordLink(link);
    end = index + 1 + title.length;
  }
  return written + text.slice(end);
}

/** As long as before, but without what the titles say: nobody is called by the title of a record. */
export const withoutRecordLinks = (text: string) =>
  replaceLinks(text, ({ start, end }) => " ".repeat(end - start));
