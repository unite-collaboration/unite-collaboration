import { hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type Draft, useComments } from "@/hooks/use-comments";
import { canBeLinked, useLinks } from "@/hooks/use-links";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { nameWithin } from "@/lib/links";
import { setQuery, showPanelBeside, useAddress } from "@/lib/route";
import { Attachments } from "./attachments";
import { Comments } from "./comments";
import { Links } from "./links";
import { RecordFields } from "./record-fields";
import { Sideways } from "./sideways";

interface RecordPanelProps {
  entity: LocalEntity;
  /** Somebody wants to comment on a place in the text. */
  draft?: Draft | undefined;
  onDraftDone?: () => void;
  /** In the drawer, which has a place of its own in the address. */
  isBeside?: boolean;
  className?: string;
}

const panels = ["details", "links", "comments", "files"];

/** What every record has, always on the same side and in the same order. */
export function RecordPanel(props: RecordPanelProps) {
  const { entity, draft, onDraftDone = () => {}, isBeside = false, className } = props;
  const { query, besidePanel } = useAddress();
  const asked = isBeside ? besidePanel : (new URLSearchParams(query).get("panel") ?? "");
  const open = panels.includes(asked) ? asked : "details";
  const hasDraft = Boolean(draft);
  const { threads } = useComments(entity.id);
  const comments = threads.filter(({ first }) => !first.data.resolvedAt).length;
  const files = useList("file").filter(({ data }) => data.targetId === entity.id).length;
  const links = useLinks(entity);

  useEffect(() => {
    if (hasDraft) show("comments", isBeside);
  }, [hasDraft, isBeside]);

  return (
    <aside aria-label={t("About {name}", { name: nameWithin(entity.type) })} className={className}>
      <Tabs value={open} onValueChange={(value) => show(String(value), isBeside)} className="gap-5">
        <Sideways>
          <TabsList className="w-max min-w-full justify-start *:gap-1 *:px-1.5 max-sm:*:gap-0.5 max-sm:*:px-1 max-sm:*:text-xs">
            <TabsTrigger value="details">{t("Details")}</TabsTrigger>
            {canBeLinked(entity.type) && (
              <TabsTrigger value="links">
                <span className="flex-1">{t("Links")}</span>
                <Count value={links.connections.length} />
              </TabsTrigger>
            )}
            <TabsTrigger value="comments">
              <span className="flex-1">{t("Comments")}</span>
              <Count value={comments} />
            </TabsTrigger>
            {entity.type !== "file" && (
              <TabsTrigger value="files">
                <span className="flex-1">{t("Files")}</span>
                <Count value={files} />
              </TabsTrigger>
            )}
          </TabsList>
        </Sideways>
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

function show(panel: string, isBeside: boolean) {
  const asked = panel === "details" ? "" : panel;
  if (isBeside) showPanelBeside(asked);
  else setQuery({ panel: asked });
}

/** At the right edge of the tab, small enough that its name stays what people read. */
const Count = ({ value }: { value: number }) =>
  value > 0 && (
    <Badge
      variant="secondary"
      className="h-4 min-w-4 bg-foreground/8 px-1 text-[0.6875rem] text-foreground/75 leading-none tabular-nums"
    >
      {value}
    </Badge>
  );
