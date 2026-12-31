import type { LocalEntity } from "@unite/sync";
import { BotIcon, ChevronDownIcon, ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "@/components/ui/toast";
import { useClient } from "@/hooks/use-sync";
import { useOwnAgent } from "@/lib/agent";
import { describeSize, describeState, openFile, usePreview } from "@/lib/files";
import { t } from "@/lib/i18n";
import { setQuery } from "@/lib/route";
import { Thumbnail } from "./thumbnail";

type FileProps = { file: LocalEntity<"file"> };

export function FileActions({ file }: FileProps) {
  const client = useClient();
  const agent = useOwnAgent();

  function describe() {
    const body = t("@{agent} Please look at this file and write a short description of it.", {
      agent: agent?.name ?? "",
    });
    void client.create("comment", { targetId: file.id, body });
    setQuery({ panel: "comments" });
  }

  return (
    <>
      {agent && (
        <Button variant="outline" size="sm" className="hidden md:flex" onClick={describe}>
          <BotIcon data-icon="inline-start" />
          {t("Let {agent} describe it", { agent: agent.name })}
        </Button>
      )}
      <Button
        size="sm"
        onClick={() =>
          openFile(client, file).catch((error: Error) =>
            toast.add({ type: "error", title: error.message }),
          )
        }
      >
        <ExternalLinkIcon data-icon="inline-start" />
        {t("Open")}
      </Button>
    </>
  );
}

/** What a file looks like, and the text that was found in it. */
export function FileContent({ file }: FileProps) {
  const { url, onError } = usePreview(file);
  const { data, content } = file;
  return (
    <div className="flex flex-col items-start gap-4 text-sm">
      {url ? (
        <img
          src={url}
          alt={data.description || data.name}
          onError={onError}
          className="max-h-[70vh] max-w-full rounded-2xl ring-1 ring-foreground/10"
        />
      ) : (
        <Thumbnail file={file} className="h-48 w-full rounded-2xl" />
      )}
      <p className="text-muted-foreground">
        {[describeSize(data.size), describeState(file)].filter(Boolean).join(", ")}
      </p>
      {content?.text && (
        <Collapsible className="w-full">
          <CollapsibleTrigger render={<Button variant="outline" size="sm" />}>
            {t("Text in this file")}
            <ChevronDownIcon data-icon="inline-end" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <p className="wrap-anywhere mt-3 max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-2xl bg-muted p-4">
              {content.text}
            </p>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
