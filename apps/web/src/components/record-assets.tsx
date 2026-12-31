import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ShapesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEntity, useList } from "@/hooks/use-sync";
import { type Asset, canHaveAssets } from "@/lib/assets";
import { t } from "@/lib/i18n";
import { newNameOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { AssetCard } from "./asset-card";
import { Sideways } from "./sideways";
import { NewAsset } from "./template-picker";

/** Below the title of a record: what has been made from it. Nothing as long as nothing has. */
export function RecordAssets({ entity }: { entity: LocalEntity }) {
  const assets = useList("asset")
    .filter(({ data }) => data.aboutId === entity.id)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!assets.length) return null;
  return (
    <section aria-label={places.assets.title}>
      <Sideways>
        <ul className="flex w-max gap-3 py-0.5">
          {assets.map((asset) => (
            <Item key={asset.id} asset={asset} />
          ))}
        </ul>
      </Sideways>
    </section>
  );
}

/** What only draws the invoice or the proposal itself is shown with its PDF. */
function Item({ asset }: { asset: Asset }) {
  const template = useEntity(asset.data.templateId, "template");
  if (template?.data.prints) return null;
  return (
    <li className="w-36">
      <AssetCard asset={asset} isAtRecord />
    </li>
  );
}

/** Where people mostly make something from. Everywhere else, it is in the menu of the record. */
const often = new Set<EntityType>([
  "document",
  "meeting",
  "project",
  "opportunity",
  "company",
  "goal",
  "idea",
]);

/** In the header of a record: makes something from it. */
export function AssetButton({ entity }: { entity: LocalEntity }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!often.has(entity.type) || !canHaveAssets(entity.type)) return null;
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={newNameOf("asset")}
        onClick={() => setIsOpen(true)}
      >
        <ShapesIcon data-icon="inline-start" />
        {t("Asset")}
      </Button>
      <NewAsset aboutId={entity.id} open={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}
