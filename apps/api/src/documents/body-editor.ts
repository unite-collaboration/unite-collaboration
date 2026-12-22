import { ServerBlockNoteEditor } from "@blocknote/server-util";
import { getDocument } from "@blocknote/server-util/dom";
import { initProseMirrorDoc, updateYFragment } from "y-prosemirror";
import * as Y from "yjs";
import { fragmentOf } from "./body.js";

/** The editor's schema and converters, without a screen. */
const editor = ServerBlockNoteEditor.create({}, getDocument());

export type Block = ReturnType<typeof editor.yXmlFragmentToBlocks>[number];

export const toBlocks = (doc: Y.Doc): Block[] => editor.yXmlFragmentToBlocks(fragmentOf(doc));
export const toMarkdown = (blocks: Block[]) => editor.blocksToMarkdownLossy(blocks);
export const fromMarkdown = (markdown: string) => editor.tryParseMarkdownToBlocks(markdown);

/**
 * Turns the body into the given blocks and returns the update that does it. Only what differs is
 * touched, so whatever others are writing elsewhere, even in the same paragraph, stays.
 */
export function replaceBlocks(doc: Y.Doc, blocks: Block[]): Uint8Array {
  const fragment = fragmentOf(doc);
  const before = Y.encodeStateVector(doc);
  const { meta } = initProseMirrorDoc(fragment, editor.editor.pmSchema);
  // Without any block, every open editor would add one on its own.
  const target = editor._blocksToProsemirrorNode(blocks.length ? blocks : [{ type: "paragraph" }]);
  doc.transact(() => updateYFragment(doc, fragment, target, meta));
  return Y.encodeStateAsUpdate(doc, before);
}

/** Where a text cursor at the end of a block is, in the form editors exchange. */
export function cursorAtEnd(doc: Y.Doc, blockId: string) {
  const text = lastText(findBlock(fragmentOf(doc), blockId));
  if (!text) return undefined;
  const position = Y.relativePositionToJSON(
    Y.createRelativePositionFromTypeIndex(text, text.length),
  );
  return { anchor: position, head: position };
}

function findBlock(parent: Y.XmlFragment, id: string): Y.XmlElement | undefined {
  for (const child of parent.toArray()) {
    if (!(child instanceof Y.XmlElement)) continue;
    if (child.getAttribute("id") === id) return child;
    const found = findBlock(child, id);
    if (found) return found;
  }
  return undefined;
}

function lastText(node: Y.XmlFragment | undefined): Y.XmlText | undefined {
  for (const child of node?.toArray().reverse() ?? []) {
    if (child instanceof Y.XmlText) return child;
    const found = child instanceof Y.XmlElement ? lastText(child) : undefined;
    if (found) return found;
  }
  return undefined;
}
