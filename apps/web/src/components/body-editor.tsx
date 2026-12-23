import type { TypeWithBody } from "@unite/contracts";
import type { Body, LocalEntity } from "@unite/sync";
import { lazy, Suspense, useEffect, useState } from "react";
import type { Place } from "@/hooks/use-comments";
import { useClient, useSync } from "@/hooks/use-sync";

const Editor = lazy(() => import("./editor"));

interface BodyEditorProps {
  type: TypeWithBody;
  entity: LocalEntity;
  /** The place somebody is writing a comment about. */
  draft?: Place | undefined;
  onComment: (draft: Place) => void;
}

/** The text of an entity. */
export function BodyEditor(props: BodyEditorProps) {
  // Texts opened before everything was loaded anew are no longer up to date.
  const { resets } = useSync();
  return <OpenBody key={resets} {...props} />;
}

function OpenBody({ type, entity, draft, onComment }: BodyEditorProps) {
  const { id } = entity;
  const client = useClient();
  const [body, setBody] = useState<Body>();

  useEffect(() => {
    let opened: Body | undefined;
    let active = true;
    void client.openBody(type, id).then((result) => {
      opened = result;
      if (active) setBody(result);
      else result.close();
    });
    const save = () => void opened?.flush();
    addEventListener("pagehide", save);
    addEventListener("visibilitychange", save);
    return () => {
      active = false;
      setBody(undefined);
      opened?.close();
      removeEventListener("pagehide", save);
      removeEventListener("visibilitychange", save);
    };
  }, [client, type, id]);

  if (!body) return null;
  return (
    <Suspense>
      <Editor body={body} entity={entity} draft={draft} onComment={onComment} />
    </Suspense>
  );
}
