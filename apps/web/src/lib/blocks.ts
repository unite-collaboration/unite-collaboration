/** Finds the blocks of the open document on the page. Their ids are the same on every device. */
const find = (blockId: string) => document.querySelector(contentOf(blockId));

// Ids come from other people's devices, so they must not be able to say anything else here.
const selectorOf = (blockId: string) => `.bn-editor .bn-block[data-id="${CSS.escape(blockId)}"]`;

/** Without the blocks inside of it. Files are drawn by a component, which adds a level. */
const contentOf = (blockId: string) =>
  `${selectorOf(blockId)} > :is(.bn-block-content, .react-renderer > .bn-block-content, .react-renderer)`;

export function textOfBlock(blockId: string) {
  const block = find(blockId);
  return block
    ? textNodesIn(block)
        .map(({ data }) => data)
        .join("")
        .trim()
    : "";
}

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

/** What people have written in a block, without the names of those who are writing in it. */
function textNodesIn(block: Element): Text[] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.parentElement?.closest("[class*=collaboration-cursor]")) found.push(node);
  }
  return found;
}

/** Where some words are in a block, or nothing if they are all of it or no longer there. */
export function rangeOf(blockId: string, words: string): Range | undefined {
  const block = find(blockId);
  // Pictures and files are commented on as a whole.
  if (!words || !block?.querySelector(".bn-inline-content, table")) return undefined;
  const nodes = textNodesIn(block);
  const text = nodes.map(({ data }) => data).join("");
  const start = text.indexOf(words);
  if (start < 0 || text.trim().length <= words.length) return undefined;
  const range = document.createRange();
  let before = 0;
  for (const node of nodes) {
    const end = before + node.length;
    if (start >= before && start < end) range.setStart(node, start - before);
    if (start + words.length > before && start + words.length <= end) {
      range.setEnd(node, start + words.length - before);
      return range;
    }
    before = end;
  }
  return undefined;
}

/** Shows which blocks have comments. A style and not part of the text, so the history stays clean. */
export function markBlocks(blockIds: string[], strength: number) {
  const selectors = [...new Set(blockIds)].map(contentOf);
  const color = `color-mix(in oklab, var(--marker) ${strength}%, transparent)`;
  return selectors.length
    ? `${selectors.join(",")} { background: ${color}; box-shadow: 0 0 0 0.25rem ${color}; border-radius: 0.25rem; }`
    : "";
}
