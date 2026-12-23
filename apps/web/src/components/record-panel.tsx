import { hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useComments } from "@/hooks/use-comments";
import { typeNames } from "@/lib/links";
import { setQuery, useAddress } from "@/lib/route";
import { Attachments, useAttachments } from "./attachments";
import { Comments, type Draft } from "./comments";
import { History } from "./history";
import { RecordFields } from "./record-fields";

interface RecordPanelProps {
  entity: LocalEntity;
  /** Somebody wants to comment on a place in the text. */
  draft?: Draft | undefined;
  onDraftDone?: () => void;
}

const panels = ["details", "comments", "files", "history"];

/** What every record has, always on the same side and in the same order. */
export function RecordPanel({ entity, draft, onDraftDone = () => {} }: RecordPanelProps) {
  const asked = new URLSearchParams(useAddress().query).get("panel") ?? "";
  const open = panels.includes(asked) ? asked : "details";
  const [hasDraft, setHasDraft] = useState(false);
  const { threads } = useComments(entity.id);
  const comments = threads.filter(({ first }) => !first.data.resolvedAt).length;
  const files = useAttachments(entity.id).length;
  const show = (panel: string) => setQuery({ panel: panel === "details" ? "" : panel });

  if (Boolean(draft) !== hasDraft) setHasDraft(Boolean(draft));
  useEffect(() => {
    if (hasDraft) setQuery({ panel: "comments" });
  }, [hasDraft]);

  return (
    <aside
      aria-label={`About this ${typeNames[entity.type].toLowerCase()}`}
      className="w-full shrink-0 lg:sticky lg:top-16 lg:max-h-[calc(100svh-4rem)] lg:w-80 2xl:w-96 lg:self-start lg:overflow-y-auto lg:border-l lg:pb-4 lg:pr-1 lg:pl-6"
    >
      <Tabs value={open} onValueChange={(value) => show(String(value))} className="gap-5">
        <TabsList className="w-full">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="comments">
            Comments <Count value={comments} />
          </TabsTrigger>
          {entity.type !== "file" && (
            <TabsTrigger value="files">
              Files <Count value={files} />
            </TabsTrigger>
          )}
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="details">
          <RecordFields entity={entity} />
        </TabsContent>
        <TabsContent value="comments">
          <Comments targetId={entity.id} draft={draft} onDraftDone={onDraftDone} />
        </TabsContent>
        {entity.type !== "file" && (
          <TabsContent value="files">
            <Attachments targetId={entity.id} />
          </TabsContent>
        )}
        <TabsContent value="history">
          <History entity={entity} />
        </TabsContent>
      </Tabs>
      {hasBody(entity.type) && (
        <p className="sr-only">Type @ in the text to comment on a paragraph.</p>
      )}
    </aside>
  );
}

const Count = ({ value }: { value: number }) =>
  value > 0 && <span className="text-muted-foreground tabular-nums">{value}</span>;
