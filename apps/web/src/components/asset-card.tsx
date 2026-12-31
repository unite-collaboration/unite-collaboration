import { memo, type ReactNode, useState } from "react";
import { useEntity } from "@/hooks/use-sync";
import {
  type Asset,
  type DesignSystem,
  previewOfAsset,
  previewOfRelease,
  type Template,
} from "@/lib/assets";
import { shortDay } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { Visitors } from "./presence";
import { RecordIcon, StateName } from "./record-badge";

interface SheetProps {
  /** Its first page. */
  src: string | undefined;
  className?: string;
}

/** The first page, all of it, whichever way round it is. */
export function SheetPicture({ src, className }: SheetProps) {
  const [failed, setFailed] = useState<string>();
  const Icon = typeIcons.asset;
  return (
    <span
      className={cn(
        "grid aspect-4/3 w-full place-items-center overflow-hidden rounded-2xl border bg-muted/60 p-3 text-muted-foreground",
        className,
      )}
    >
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(src)}
          className="max-h-full min-h-0 max-w-full rounded-[3px] bg-white shadow-sm ring-1 ring-foreground/10"
        />
      ) : (
        Icon && <Icon aria-hidden="true" className="size-8" />
      )}
    </span>
  );
}

interface CardProps {
  entity: Asset | Template | DesignSystem;
  src: string | undefined;
  search?: string;
  children?: ReactNode;
}

const Card = ({ entity, src, search = "", children }: CardProps) => (
  <a
    href={hrefOf(entity) + search}
    data-record={entity.id}
    className="group flex h-full flex-col gap-2 rounded-2xl text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
  >
    <SheetPicture src={src} className="lifts" />
    <span className="flex min-w-0 items-start gap-2 px-1">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 font-medium group-hover:underline">
          {titleOf(entity) || t("Untitled")}
        </span>
        {children}
      </span>
      <Visitors id={entity.id} />
    </span>
  </a>
);

/** An asset, recognized by its first page. With `isAtRecord`, where everybody knows what it is about. */
export const AssetCard = memo(function AssetCard({
  asset,
  search,
  isAtRecord,
}: {
  asset: Asset;
  search?: string;
  isAtRecord?: boolean;
}) {
  const about = useEntity(asset.data.aboutId);
  // The PDF of an invoice or a proposal is as far as that is.
  const isMain = !!about && "layoutId" in about.data && about.data.layoutId === asset.id;
  // The server has to know it before it can draw it.
  const src = asset.pending ? undefined : previewOfAsset(asset, about);
  return (
    <Card entity={asset} src={src} {...(search && { search })}>
      <span className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
        {isMain && <span className="font-medium text-foreground">PDF</span>}
        <StateName entity={isMain ? about : asset} />
        {asset.data.finalOn ? shortDay(asset.data.finalOn) : <Ago at={asset.updatedAt} />}
      </span>
      {about && !isAtRecord && (
        <span className="flex min-w-0 items-center gap-1 pt-0.5 text-muted-foreground text-xs">
          <RecordIcon entity={about} className="size-3.5" />
          <span className="truncate">{titleOf(about)}</span>
        </span>
      )}
    </Card>
  );
});

/** A template or a design system, with what it says about itself. */
export const TemplateCard = memo(function TemplateCard({
  entity,
  search,
}: {
  entity: Template | DesignSystem;
  search?: string;
}) {
  const design = useEntity(
    "designSystemId" in entity.data ? entity.data.designSystemId : undefined,
    "design_system",
  );
  return (
    <Card entity={entity} src={previewOfRelease(entity.data.release)} {...(search && { search })}>
      <span className="line-clamp-2 text-muted-foreground text-xs">
        {design ? titleOf(design) : entity.data.description}
      </span>
    </Card>
  );
});
