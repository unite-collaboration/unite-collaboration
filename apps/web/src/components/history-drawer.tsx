import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useEntity } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { History } from "./history";

/** Who changed what in a record. Rarely needed, so it is behind the three dots. */
export function HistoryDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const entity = useEntity(id);
  return (
    <Sheet open={Boolean(entity)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("History")}</SheetTitle>
          <SheetDescription className="truncate">{entity && titleOf(entity)}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-6 text-sm">
          {entity && <History entity={entity} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
