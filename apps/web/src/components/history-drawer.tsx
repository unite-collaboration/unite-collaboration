import { useEntity } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { History } from "./history";
import { Panel, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "./panel";

/** Who changed what in a record. Rarely needed, so it is behind the three dots. */
export function HistoryDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const entity = useEntity(id);
  return (
    <Panel open={Boolean(entity)} onOpenChange={(open) => !open && onClose()}>
      <PanelContent isTall className="data-[side=right]:sm:max-w-md">
        <PanelHeader>
          <PanelTitle>{t("History")}</PanelTitle>
          <PanelDescription className="truncate">{entity && titleOf(entity)}</PanelDescription>
        </PanelHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-6 text-sm">
          {entity && <History entity={entity} />}
        </div>
      </PanelContent>
    </Panel>
  );
}
