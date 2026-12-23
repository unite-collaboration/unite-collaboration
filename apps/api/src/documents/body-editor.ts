import { BlockNoteSchema, createBlockSpec, createInlineContentSpec } from "@blocknote/core";
import { ServerBlockNoteEditor } from "@blocknote/server-util";
import { getDocument } from "@blocknote/server-util/dom";
import {
  calloutConfig,
  mentionConfig,
  type TextPartName,
  type TypeWithBody,
  textPartsOf,
} from "@unite/contracts";
import { initProseMirrorDoc, updateYFragment } from "y-prosemirror";
import * as Y from "yjs";
import { fragmentOf } from "./body.js";
import { type PlainBlock, fromMarkdown as parse, toMarkdown as print } from "./markdown.js";

/** Nobody sees these here. How they look is in the app. */
const invisible = (tag: string) => () => ({ dom: getDocument().createElement(tag) });

const schema = BlockNoteSchema.create().extend({
  blockSpecs: {
    callout: createBlockSpec(calloutConfig, {
      render: () => {
        const dom = getDocument().createElement("div");
        return { dom, contentDOM: dom };
      },
    })(),
  },
  inlineContentSpecs: {
    mention: createInlineContentSpec(mentionConfig, { render: invisible("span") }),
  },
});

/** The editor's schema and converters, without a screen. */
const editor = ServerBlockNoteEditor.create({ schema: schema as never }, getDocument());

export type Block = PlainBlock;

export const toBlocks = (doc: Y.Doc, part?: TextPartName): Block[] =>
  editor.yXmlFragmentToBlocks(fragmentOf(doc, part)) as unknown as Block[];
export const toMarkdown = (blocks: readonly Block[]): string => print(blocks);
export const fromMarkdown = (markdown: string): Block[] => parse(markdown);

/**
 * Turns the body into the given blocks and returns the update that does it. Only what differs is
 * touched, so whatever others are writing elsewhere, even in the same paragraph, stays.
 */
export function replaceBlocks(
  doc: Y.Doc,
  blocks: readonly Block[],
  part?: TextPartName,
): Uint8Array {
  const fragment = fragmentOf(doc, part);
  const before = Y.encodeStateVector(doc);
  const { meta } = initProseMirrorDoc(fragment, editor.editor.pmSchema);
  // Without any block, every open editor would add one on its own.
  const all = blocks.length ? blocks : [{ type: "paragraph" }];
  const target = editor._blocksToProsemirrorNode(all as never);
  doc.transact(() => updateYFragment(doc, fragment, target, meta));
  return Y.encodeStateAsUpdate(doc, before);
}

/** All texts of a record of this type, to compare them with how they were before. */
export const contentOf = (doc: Y.Doc, type: TypeWithBody) =>
  textPartsOf(type).map((part) => toBlocks(doc, part));

/** Makes a document say what another one says, and returns the update that does it. */
export function copyContent(doc: Y.Doc, from: Y.Doc, type: TypeWithBody): Uint8Array {
  const before = Y.encodeStateVector(doc);
  doc.transact(() => {
    for (const part of textPartsOf(type)) replaceBlocks(doc, toBlocks(from, part), part);
  });
  return Y.encodeStateAsUpdate(doc, before);
}

/** Where a text cursor at the end of a block is, in the form editors exchange. */
export function cursorAtEnd(doc: Y.Doc, blockId: string, part?: TextPartName) {
  const text = lastText(findBlock(fragmentOf(doc, part), blockId));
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
