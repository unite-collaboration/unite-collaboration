import type { Body, LocalEntity } from "@unite/sync";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Attachments } from "./attachments";
import { Comments } from "./comments";
import { Visitors } from "./document-list";
import { History } from "./history";
import { TextField } from "./text-field";
import { useSync } from "./use-sync";

const Editor = lazy(() => import("./editor"));

export function DocumentPage({ id }: { id: string }) {
  const client = useSync();
  const entity = client.get(id);
  const document = entity?.type === "document" ? (entity as LocalEntity<"document">) : undefined;
  const exists = document !== undefined;

  useEffect(() => {
    if (!exists) return;
    client.setFocus({ entityId: id, field: null, activity: "viewing" });
    return () => client.setFocus(null);
  }, [client, id, exists]);

  if (!document) return <p className="p-6">This document does not exist or was deleted.</p>;
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <main className="mx-auto grid w-full min-w-0 max-w-3xl flex-1 content-start gap-4 p-4">
        <TextField
          entity={document}
          field="title"
          value={document.data.title}
          label="Title"
          required
        />
        <OpenBody key={client.resets} id={id} />
      </main>
      <aside
        aria-label="About this document"
        className="grid w-full content-start gap-4 p-4 md:w-96 md:border-l"
      >
        <div className="flex flex-wrap gap-1 empty:hidden">
          <Visitors id={id} />
        </div>
        <Attachments targetId={id} />
        <Comments targetId={id} />
        <History entity={document} />
        <Button
          variant="destructive"
          size="sm"
          className="justify-self-start"
          onClick={() => void client.delete("document", id)}
        >
          Delete document
        </Button>
      </aside>
    </div>
  );
}

function OpenBody({ id }: { id: string }) {
  const client = useSync();
  const [body, setBody] = useState<Body>();

  useEffect(() => {
    let opened: Body | undefined;
    let active = true;
    void client.openBody("document", id).then((result) => {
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
  }, [client, id]);

  if (!body) return null;
  return (
    <Suspense>
      <Editor body={body} entityId={id} />
    </Suspense>
  );
}
