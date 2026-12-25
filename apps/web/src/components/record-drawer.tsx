import type { LocalEntity } from "@unite/sync";
import { Maximize2Icon } from "lucide-react";
import { useState } from "react";
import { type Draft, NOWHERE } from "@/hooks/use-comments";
import { useEntity, useViewing } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { closeBeside, useAddress } from "@/lib/route";
import { LinkButton } from "./link-button";
import { Panel, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "./panel";
import { Visitors } from "./presence";
import { QuickComment } from "./quick-comment";
import { RecordActions, RecordContent } from "./record-content";
import { RecordMenu, RecordMenuArea } from "./record-menu";
import { RecordPanel } from "./record-panel";
import { SavingState } from "./saving-state";

/** A record on top of the page somebody is on, for a look or a quick change. The address knows which one. */
export function RecordDrawer() {
  const { beside } = useAddress();
  // Stays there while the drawer moves out of sight.
  const [last, setLast] = useState(beside);
  if (beside && beside !== last) setLast(beside);
  const entity = useEntity(last);
  return (
    <Panel open={Boolean(beside && entity)} onOpenChange={(open) => !open && closeBeside()}>
      <PanelContent isTall className="data-[side=right]:sm:max-w-2xl">
        {entity && <Details key={entity.id} entity={entity} />}
      </PanelContent>
    </Panel>
  );
}

function Details({ entity }: { entity: LocalEntity }) {
  const [draft, setDraft] = useState<Draft>();
  const { besidePanel } = useAddress();
  useViewing(entity);
  return (
    <>
      {/* The button to close it is at the right. */}
      <PanelHeader className="flex-row items-center gap-1 pr-14 pb-2 sm:pl-10">
        <PanelTitle className="min-w-0 flex-1 truncate font-normal text-muted-foreground text-sm">
          {typeNames[entity.type]}
        </PanelTitle>
        <PanelDescription className="sr-only">{titleOf(entity)}</PanelDescription>
        <Visitors id={entity.id} size="default" />
        <SavingState entity={entity} />
        <RecordActions entity={entity} />
        <LinkButton
          variant="ghost"
          size="icon-sm"
          aria-label={t("Open as a page")}
          title={t("Open as a page")}
          href={hrefOf(entity)}
        >
          <Maximize2Icon />
        </LinkButton>
        <RecordMenu entity={entity} />
      </PanelHeader>
      <RecordMenuArea className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden px-6 pb-6 sm:px-10">
        <RecordContent entity={entity} draft={draft} onComment={setDraft} />
        <RecordPanel
          entity={entity}
          isBeside
          draft={draft}
          onDraftDone={() => setDraft(undefined)}
          className="border-t pt-5"
        />
      </RecordMenuArea>
      {besidePanel !== "comments" && (
        <div className="lg:hidden">
          <QuickComment targetId={entity.id} onSent={() => setDraft({ ...NOWHERE })} />
        </div>
      )}
    </>
  );
}
