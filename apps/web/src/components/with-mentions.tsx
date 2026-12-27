import { findMentions, findRecordLinks, type Mention as Known } from "@unite/contracts";
import { Fragment } from "react";
import { useActors } from "@/hooks/use-sync";
import { Mention } from "./mention";

interface WithMentionsProps {
  text: string;
  known: readonly Known[];
  /** Where all of it is a button already, records are only words. */
  isPlain?: boolean;
  /** On a filled background, records have the colour of the text. */
  isFilled?: boolean;
}

/** A text with the names in it highlighted, and the records in it as links. */
export function WithMentions({ text, known, isPlain, isFilled }: WithMentionsProps) {
  const found = [
    ...findMentions(text, useActors(), known).map((mention) => ({ ...mention, link: undefined })),
    ...findRecordLinks(text).map((link) => ({ start: link.start, end: link.end, link })),
  ].sort((a, b) => a.start - b.start);
  let end = 0;
  const parts = found.map((mention) => {
    const before = text.slice(end, mention.start);
    end = mention.end;
    return (
      <Fragment key={mention.start}>
        {before}
        {mention.link && !isPlain ? (
          <Mention
            entity={mention.link.type}
            id={mention.link.id}
            title={mention.link.title}
            isFilled={isFilled}
          />
        ) : (
          <strong className="font-semibold">
            {mention.link?.title ?? text.slice(mention.start, mention.end)}
          </strong>
        )}
      </Fragment>
    );
  });
  return [...parts, text.slice(end)];
}
