import type { Dates, Entity, Origin } from "@unite/contracts";
import type { BlockInfo } from "../documents/documents.service.js";

export const json = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
});
export const failure = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

/** How much text comes at once. More would leave an agent no room to think. */
export const TEXT_PART_LENGTH = 30_000;
/** What comes with every block or utterance besides its text. */
const ENTRY_LENGTH = 70;

/** As many as fit, but at least one, and where to read on. */
export function cutPage<T>(all: readonly T[], offset: number, lengthOf: (each: T) => number) {
  let size = 0;
  let end = offset;
  for (; end < all.length; end++) {
    size += lengthOf(all[end] as T) + ENTRY_LENGTH;
    if (size > TEXT_PART_LENGTH && end > offset) break;
  }
  return { page: all.slice(offset, end), ...(end < all.length && { nextOffset: end }) };
}

/** Only the headings, with how much is below each. */
export const headingsOf = (blocks: BlockInfo[]) =>
  blocks.flatMap(({ level, markdown, ...block }, index) => {
    if (!level) return [];
    const title = (markdown.split("\n")[0] ?? "").replace(/^(#+ |<details>\s*<summary>)/, "");
    return [{ ...block, level, title, blocks: sectionAt(blocks, index).length }];
  });

/** A heading and everything until the next one that is as large. */
export function sectionOf(blocks: BlockInfo[], id: string) {
  const index = blocks.findIndex((block) => block.id === id);
  return index === -1 ? undefined : sectionAt(blocks, index);
}

function sectionAt(blocks: BlockInfo[], start: number) {
  const { level, part } = blocks[start] ?? {};
  if (!level) return blocks.slice(start, start + 1);
  const length = blocks
    .slice(start + 1)
    .findIndex((block) => block.part !== part || (block.level && block.level <= level));
  return blocks.slice(start, length === -1 ? undefined : start + 1 + length);
}

const DATES = ["createdAt", "updatedAt"];
const ORIGIN = ["externalId", "sourceUrl", "createdById", "importId"];

/** For agents, when and where something comes from are fields like any other. */
export function splitFields(fields: Record<string, unknown>) {
  const pick = (names: string[]) =>
    Object.fromEntries(
      Object.entries(fields).filter(([name, value]) => names.includes(name) && value !== undefined),
    );
  const isData = ([name]: [string, unknown]) => ![...DATES, ...ORIGIN].includes(name);
  return {
    data: Object.fromEntries(Object.entries(fields).filter(isData)),
    dates: pick(DATES) as Dates,
    origin: pick(ORIGIN) as Origin,
  };
}

/** The text of a file has its own tool. */
export const withoutText = ({ content, ...entity }: Entity) => ({
  ...entity,
  ...(content && { state: content.state }),
});
