/** Finds the blocks of the open document on the page. Their ids are the same on every device. */
const find = (blockId: string) =>
  document.querySelector(`${selectorOf(blockId)} > .bn-block-content`);

// Ids come from other people's devices, so they must not be able to say anything else here.
const selectorOf = (blockId: string) => `.bn-editor .bn-block[data-id="${CSS.escape(blockId)}"]`;

export const textOfBlock = (blockId: string) => find(blockId)?.textContent?.trim() ?? "";

/** Scrolls to a block and points it out. Returns false if it does not exist any more. */
export function showBlock(blockId: string): boolean {
  const block = find(blockId);
  block?.scrollIntoView({ behavior: "smooth", block: "center" });
  block?.animate(
    [
      { backgroundColor: "color-mix(in oklab, var(--ring) 35%, transparent)" },
      { backgroundColor: "transparent" },
    ],
    1_200,
  );
  return Boolean(block);
}

/** Shows which blocks have comments. A style and not part of the text, so the history stays clean. */
export function markBlocks(blockIds: string[]) {
  const selectors = [...new Set(blockIds)].map((id) => `${selectorOf(id)} > .bn-block-content`);
  return selectors.length
    ? `${selectors.join(",")} { box-shadow: -10px 0 0 -7px var(--ring); }`
    : "";
}
