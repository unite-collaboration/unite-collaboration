import { hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useComments } from "@/hooks/use-comments";
import { canBeLinked, useLinks } from "@/hooks/use-links";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { nameWithin } from "@/lib/links";
import { setQuery, useAddress } from "@/lib/route";
import { Attachments } from "./attachments";
import { Comments, type Draft } from "./comments";
import { Links } from "./links";
import { RecordFields } from "./record-fields";

interface RecordPanelProps {
  entity: LocalEntity;
  /** Somebody wants to comment on a place in the text. */
  draft?: Draft | undefined;
  onDraftDone?: () => void;
  /** In the drawer. The address says only what is open on the page behind it. */
  isBeside?: boolean;
  className?: string;
}

const panels = ["details", "links", "comments", "files"];

/** What every record has, always on the same side and in the same order. */
export function RecordPanel(props: RecordPanelProps) {
  const { entity, draft, onDraftDone = () => {}, isBeside = false, className } = props;
  const { query } = useAddress();
  const [chosen, setChosen] = useState("");
  const asked = isBeside ? chosen : (new URLSearchParams(query).get("panel") ?? "");
  const open = panels.includes(asked) ? asked : "details";
  const [hasDraft, setHasDraft] = useState(false);
  const { threads } = useComments(entity.id);
  const comments = threads.filter(({ first }) => !first.data.resolvedAt).length;
  const files = useList("file").filter(({ data }) => data.targetId === entity.id).length;
  const links = useLinks(entity);
  const show = isBeside
    ? setChosen
    : (panel: string) => setQuery({ panel: panel === "details" ? "" : panel });

  if (Boolean(draft) !== hasDraft) {
    setHasDraft(Boolean(draft));
    if (draft) setChosen("comments");
  }
  useEffect(() => {
    if (hasDraft && !isBeside) setQuery({ panel: "comments" });
  }, [hasDraft, isBeside]);

  return (
    <aside aria-label={t("About {name}", { name: nameWithin(entity.type) })} className={className}>
      <Tabs value={open} onValueChange={(value) => show(String(value))} className="gap-5">
        <TabsList className="w-full *:gap-1 *:px-1.5">
          <TabsTrigger value="details">{t("Details")}</TabsTrigger>
          {canBeLinked(entity.type) && (
            <TabsTrigger value="links">
              {t("Links")} <Count value={links.connections.length} />
            </TabsTrigger>
          )}
          <TabsTrigger value="comments">
            {t("Comments")} <Count value={comments} />
          </TabsTrigger>
          {entity.type !== "file" && (
            <TabsTrigger value="files">
              {t("Files")} <Count value={files} />
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="details">
          <RecordFields entity={entity} />
        </TabsContent>
        {canBeLinked(entity.type) && (
          <TabsContent value="links">
            <Links entity={entity} {...links} />
          </TabsContent>
        )}
        <TabsContent value="comments">
          <Comments targetId={entity.id} draft={draft} onDraftDone={onDraftDone} />
        </TabsContent>
        {entity.type !== "file" && (
          <TabsContent value="files">
            <Attachments target={entity} />
          </TabsContent>
        )}
      </Tabs>
      {hasBody(entity.type) && (
        <p className="sr-only">{t("Type @ in the text to comment on a paragraph.")}</p>
      )}
    </aside>
  );
}

const Count = ({ value }: { value: number }) =>
  value > 0 && <span className="text-muted-foreground tabular-nums">{value}</span>;
