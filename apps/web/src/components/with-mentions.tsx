import { findMentions, type Mention } from "@unite/contracts";
import { Fragment } from "react";
import { useActors } from "@/hooks/use-sync";

/** A text with the names in it highlighted. */
export function WithMentions({ text, known }: { text: string; known: readonly Mention[] }) {
  const found = findMentions(text, useActors(), known);
  let end = 0;
  const parts = found.map((mention) => {
    const before = text.slice(end, mention.start);
    end = mention.end;
    return (
      <Fragment key={mention.start}>
        {before}
        <strong className="font-semibold">{text.slice(mention.start, mention.end)}</strong>
      </Fragment>
    );
  });
  return [...parts, text.slice(end)];
}
