import { createExtension } from "@blocknote/core";
import { findTimes } from "@unite/contracts";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

type Document = Parameters<typeof DecorationSet.create>[0];

/** Only drawn, so that the text itself stays what somebody wrote. */
function draw(doc: Document) {
  const found: Decoration[] = [];
  doc.descendants((node, position) => {
    if (!node.isText || !node.text) return;
    for (const { start, end, at } of findTimes(node.text)) {
      found.push(
        Decoration.inline(position + start, position + end, {
          class: "time-reference",
          "data-at": String(at),
        }),
      );
    }
  });
  return DecorationSet.create(doc, found);
}

/** Makes times such as [16:45] in the text of a meeting look like links to its transcript. */
export const timeReferences = createExtension({
  key: "time-references",
  prosemirrorPlugins: [
    new Plugin<DecorationSet>({
      state: {
        init: (_, { doc }) => draw(doc),
        apply: (transaction, before) => (transaction.docChanged ? draw(transaction.doc) : before),
      },
      props: {
        decorations(state) {
          return this.getState(state);
        },
      },
    }),
  ],
});

/** The time somebody clicked on, if there was one. */
export function timeAt(target: EventTarget): number | undefined {
  const at = (target as Element).closest?.<HTMLElement>(".time-reference")?.dataset.at;
  return at === undefined ? undefined : Number(at);
}
