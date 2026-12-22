import type { LocalEntity } from "@unite/sync";
import { BotIcon, ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useOwnAgent } from "./agent";
import { Fields } from "./field";
import { describeSize, describeState, openFile, usePreview } from "./files";
import { Visitors } from "./presence";
import { About } from "./record-page";
import { useEntity, useSync, useViewing } from "./use-sync";

export function FilePage({ id }: { id: string }) {
  const file = useEntity(id, "file");
  if (!file) return <p className="p-6">This file does not exist or was deleted.</p>;
  return <Page file={file} />;
}

function Page({ file }: { file: LocalEntity<"file"> }) {
  useViewing(file);
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <main className="mx-auto grid w-full min-w-0 max-w-3xl flex-1 content-start gap-4 p-4">
        <Preview file={file} />
        <FileText file={file} />
      </main>
      <Details file={file} />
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

function Details({ file }: { file: LocalEntity<"file"> }) {
  const client = useSync();
  const agent = useOwnAgent();
  const { id } = file;
  return (
    <aside
      aria-label="About this file"
      className="grid w-full content-start gap-4 p-4 md:w-96 md:border-l"
    >
      <div className="flex flex-wrap gap-1 empty:hidden">
        <Visitors id={id} />
      </div>
      <Fields entity={file} />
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
      <About entity={file} />
    </aside>
  );
}
