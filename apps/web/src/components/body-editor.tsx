import type { TextPartName, TypeWithBody } from "@unite/contracts";
import type { Body, LocalEntity } from "@unite/sync";
import { lazy, Suspense } from "react";
import { useBody } from "@/hooks/use-body";
import type { Draft } from "@/hooks/use-comments";

const Editor = lazy(() => import("./editor"));

export interface TextProps {
  entity: LocalEntity;
  /** The place somebody is writing a comment about. */
  draft?: Draft | undefined;
  onComment: (draft: Draft) => void;
  /** Whoever cannot change it still reads it. */
  isReadOnly?: boolean | undefined;
}

/** The text of an entity. */
export function BodyEditor({ type, ...props }: TextProps & { type: TypeWithBody }) {
  const body = useBody(type, props.entity.id);
  return body && <OpenText body={body} {...props} />;
}

interface OpenTextProps extends TextProps {
  body: Body;
  /** Which one, if there are several. */
  part?: TextPartName;
  onTime?: (at: number) => void;
}

/** One text of what is open already. */
export const OpenText = ({ part = "notes", draft, ...props }: OpenTextProps) => (
  <Suspense>
    <Editor key={`${props.body.doc.guid}:${part}`} part={part} draft={draft} {...props} />
  </Suspense>
);
