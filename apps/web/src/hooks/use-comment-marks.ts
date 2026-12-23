import { MAX_QUOTE_LENGTH } from "@unite/contracts";
import { useEffect, useId, useState } from "react";
import type { Doc } from "yjs";
import { markBlocks, rangeOf } from "@/lib/blocks";
import type { Place } from "./use-comments";

/** In percent of the colour of a marker. */
const COMMENTED = 22;
const WRITING = 50;

/** As a comment about a whole block says it: long ones are cut off. */
const isWhole = ({ quote }: Place) => quote.length >= MAX_QUOTE_LENGTH;

/**
 * Marks in the text what has comments: single words, or a whole block of any kind. Nothing is written into
 * the text for it. Returns the style that does it.
 */
export function useCommentMarks(doc: Doc, places: Place[], draft: Place | undefined): string {
  const name = `comments-${useId().replace(/\W/g, "")}`;
  const [whole, setWhole] = useState({ commented: "", writing: "" });
  // The same places make the same text, however often this renders.
  const wanted = JSON.stringify([places, draft ? [draft] : []]);

  useEffect(() => {
    const [commented, writing] = JSON.parse(wanted) as [Place[], Place[]];
    let frame = 0;
    function mark() {
      const show = (all: Place[], highlight: string) => {
        const ranges: Range[] = [];
        const blocks = all.flatMap((place) => {
          const range = !isWhole(place) && rangeOf(place.blockId ?? "", place.quote);
          if (range) ranges.push(range);
          return range || !place.blockId ? [] : [place.blockId];
        });
        // Older browsers mark nothing smaller than a block, and only leave the words out.
        if ("highlights" in CSS) CSS.highlights.set(highlight, new Highlight(...ranges));
        return blocks.join();
      };
      const next = {
        commented: show(commented, name),
        writing: show(writing, `${name}-draft`),
      };
      setWhole((now) =>
        now.commented === next.commented && now.writing === next.writing ? now : next,
      );
    }
    // After the text itself has been drawn.
    const plan = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(mark);
      });
    };
    plan();
    doc.on("update", plan);
    return () => {
      cancelAnimationFrame(frame);
      doc.off("update", plan);
      if (!("highlights" in CSS)) return;
      CSS.highlights.delete(name);
      CSS.highlights.delete(`${name}-draft`);
    };
  }, [doc, wanted, name]);

  const words = (highlight: string, strength: number) =>
    `::highlight(${highlight}) { background-color: color-mix(in oklab, var(--marker) ${strength}%, transparent); text-decoration: underline 2px color-mix(in oklab, var(--marker) 90%, var(--foreground)); }`;
  return [
    words(name, 35),
    words(`${name}-draft`, 70),
    markBlocks(whole.commented.split(",").filter(Boolean), COMMENTED),
    markBlocks(whole.writing.split(",").filter(Boolean), WRITING),
  ].join("\n");
}
