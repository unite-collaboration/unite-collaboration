import type { LocalEntity } from "@unite/sync";
import { PlusIcon, ShapesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useList } from "@/hooks/use-sync";
import type { Asset } from "@/lib/assets";
import { t } from "@/lib/i18n";
import { AssetCard } from "./asset-card";
import { Nothing } from "./nothing";
import { NewAsset } from "./template-picker";

/** What has been made from a record, the latest first. */
export const useAssetsOf = (id: string): Asset[] =>
  useList("asset")
    .filter(({ data }) => data.aboutId === id)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Beside a record: everything made from it, as many as people like, and a way to make one more. */
export function RecordAssets({ entity, assets }: { entity: LocalEntity; assets: Asset[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const layoutId = "layoutId" in entity.data ? entity.data.layoutId : null;
  const add = (
    <Button variant="outline" onClick={() => setIsOpen(true)}>
      <PlusIcon data-icon="inline-start" />
      {t("New asset")}
    </Button>
  );
  return (
    <div className="flex flex-col items-start gap-5">
      {assets.length > 0 ? (
        <>
          <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-5">
            {assets.map((asset) => (
              <li key={asset.id} className="min-w-0">
                <AssetCard asset={asset} isAtRecord isMain={asset.id === layoutId} />
              </li>
            ))}
          </ul>
          {add}
        </>
      ) : (
        <Nothing icon={ShapesIcon} title={t("No assets yet")} action={add}>
          {t("PDFs made from what is here.")}
        </Nothing>
      )}
      <NewAsset aboutId={entity.id} open={isOpen} onOpenChange={setIsOpen} />
    </div>
  );
}
