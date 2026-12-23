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

/** Asks whoever shows only one of several texts to open the one a block is in. */
const WANTED = "unite:block";

/** Scrolls to a block and points it out. Returns false if it does not exist any more. */
export function showBlock(blockId: string): boolean {
  const block = find(blockId);
  if (block) {
    pointOut(block);
    return true;
  }
  return !dispatchEvent(new CustomEvent(WANTED, { detail: blockId, cancelable: true }));
}

/** `open` returns whether it knows the block. Once it is on the page, it is pointed out. */
export function onBlockWanted(open: (blockId: string) => boolean): () => void {
  const listen = (event: Event) => {
    const blockId = (event as CustomEvent<string>).detail;
    if (!open(blockId)) return;
    event.preventDefault();
    waitFor(() => find(blockId), pointOut);
  };
  addEventListener(WANTED, listen);
  return () => removeEventListener(WANTED, listen);
}

const MAX_FRAMES = 120;

/** Goes on as soon as something has been drawn, or not at all if it never is. */
export function waitFor<T>(
  look: () => T | null | undefined,
  then: (found: T) => void,
  frames = MAX_FRAMES,
) {
  const found = look();
  if (found) then(found);
  else if (frames > 0) requestAnimationFrame(() => waitFor(look, then, frames - 1));
}

export function pointOut(element: Element) {
  element.scrollIntoView({ behavior: "smooth", block: "center" });
  light(element);
}

const FRAMES_TO_SETTLE = 20;

/**
 * For a very long list, of which the browser only guesses how tall the parts out of sight are. Everything
 * moves once they are laid out, so this goes there at once and stays with it until nothing moves any more.
 */
export function pointOutFar(element: Element, frames = FRAMES_TO_SETTLE) {
  element.scrollIntoView({ behavior: "instant", block: "center" });
  if (frames > 0) requestAnimationFrame(() => pointOutFar(element, frames - 1));
  else light(element);
}

function light(element: Element) {
  element.animate(
    [
      { backgroundColor: "color-mix(in oklab, var(--ring) 35%, transparent)" },
      { backgroundColor: "transparent" },
    ],
    1_200,
  );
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
