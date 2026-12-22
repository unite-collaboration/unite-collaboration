import type { LocalEntity } from "@unite/sync";
import { BotIcon, ExternalLinkIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useOwnAgent } from "./agent";
import { Comments } from "./comments";
import { Visitors } from "./document-list";
import { describeSize, describeState, openFile, usePreview } from "./files";
import { History } from "./history";
import { hrefOf, titleOf } from "./links";
import { TextField } from "./text-field";
import { useSync } from "./use-sync";

export function FilePage({ id }: { id: string }) {
  const client = useSync();
  const entity = client.get(id);
  const file = entity?.type === "file" ? (entity as LocalEntity<"file">) : undefined;
  const exists = file !== undefined;

  useEffect(() => {
    if (!exists) return;
    client.setFocus({ entityId: id, field: null, activity: "viewing" });
    return () => client.setFocus(null);
  }, [client, id, exists]);

  if (!file) return <p className="p-6">This file does not exist or was deleted.</p>;
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <main className="mx-auto grid w-full min-w-0 max-w-3xl flex-1 content-start gap-4 p-4">
        <Preview file={file} />
        <FileText file={file} />
      </main>
      <About file={file} />
    </div>
  );
}

function Preview({ file }: { file: LocalEntity<"file"> }) {
  const client = useSync();
  const url = usePreview(file);
  const [problem, setProblem] = useState("");
  return (
    <div className="grid justify-items-start gap-3">
      {url && (
        <img
          src={url}
          alt={file.data.description || file.data.name}
          className="max-h-[70vh] max-w-full rounded-2xl ring-1 ring-foreground/10"
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onClick={() => {
            setProblem("");
            openFile(client, file).catch((error: Error) => setProblem(error.message));
          }}
        >
          <ExternalLinkIcon data-icon="inline-start" /> Open
        </Button>
        <span className="text-muted-foreground text-sm">
          {[describeSize(file.data.size), describeState(file)].filter(Boolean).join(", ")}
        </span>
      </div>
      {problem && (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      )}
    </div>
  );
}

function FileText({ file: { content } }: { file: LocalEntity<"file"> }) {
  if (!content?.text) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">Text in this file</summary>
      <p className="mt-2 max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-muted p-4">
        {content.text}
      </p>
    </details>
  );
}

function About({ file }: { file: LocalEntity<"file"> }) {
  const client = useSync();
  const agent = useOwnAgent();
  const { id, data } = file;
  const target = data.targetId ? client.get(data.targetId) : undefined;
  return (
    <aside
      aria-label="About this file"
      className="grid w-full content-start gap-4 p-4 md:w-96 md:border-l"
    >
      <div className="flex flex-wrap gap-1 empty:hidden">
        <Visitors id={id} />
      </div>
      <TextField entity={file} field="name" value={data.name} label="Name" required />
      <TextField
        entity={file}
        field="description"
        value={data.description}
        label="Description"
        placeholder="What is it, and what is it for?"
        multiline
      />
      {agent && (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() =>
            void client.create("comment", {
              targetId: id,
              body: "@claude Please look at this file and write a short description of it.",
            })
          }
        >
          <BotIcon data-icon="inline-start" /> Let Claude describe it
        </Button>
      )}
      {target && (
        <p className="text-sm">
          Belongs to{" "}
          <a href={hrefOf(target)} className="underline underline-offset-4">
            {titleOf(target)}
          </a>
        </p>
      )}
      <Comments targetId={id} />
      <History entity={file} />
      <Button
        variant="destructive"
        size="sm"
        className="justify-self-start"
        onClick={() => void client.delete("file", id)}
      >
        Delete file
      </Button>
    </aside>
  );
}
