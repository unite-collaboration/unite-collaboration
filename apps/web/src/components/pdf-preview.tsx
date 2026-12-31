import type { SentVersion } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { DownloadIcon, FileTextIcon, PencilLineIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useDrawnPages, useManifest, useVersionOf } from "@/hooks/use-assets";
import { type Layout, useLayout } from "@/hooks/use-layout";
import { useSaving } from "@/hooks/use-saving";
import { request } from "@/lib/api";
import type { ConfigNode } from "@/lib/assets";
import { shortDay } from "@/lib/fields";
import { pagesOf, pdfOf } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { PageStack, Problems } from "./asset-pages";
import { LinkButton } from "./link-button";
import { Panel, PanelContent, PanelFooter, PanelHeader, PanelTitle } from "./panel";

type Printed = LocalEntity<"proposal" | "invoice">;

/** What the customer gets, to look at and to save. */
export function PdfButton({ entity, isBeside }: { entity: Printed; isBeside?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={t("Show PDF")}
        // Where there is little room, only the most important action has a word: on a phone, and beside the details on a tablet.
        className={cn(isBeside && "@max-[38rem]/header:size-8 @max-[38rem]/header:p-0!")}
        onClick={() => setIsOpen(true)}
      >
        <FileTextIcon
          data-icon="inline-start"
          className={cn(isBeside && "@max-[38rem]/header:mx-0")}
        />
        <span className={cn(isBeside && "@max-[38rem]/header:hidden")}>PDF</span>
      </Button>
      <Panel open={isOpen} onOpenChange={setIsOpen}>
        <PanelContent className="data-[side=right]:sm:max-w-3xl" isTall>
          <Preview entity={entity} />
        </PanelContent>
      </Panel>
    </>
  );
}

/** Which versions the customer has. It changes with what the proposal says about itself. */
function useSentVersions({ type, id, data }: Printed) {
  const [sent, setSent] = useState<SentVersion[]>([]);
  const isWaiting = useSaving().pendingCount > 0;
  useEffect(() => {
    if (type !== "proposal" || isWaiting) return;
    let isGone = false;
    // Without them, there is still the PDF, and what is wrong is said there.
    request<SentVersion[]>("GET", `proposals/${id}/versions`).then(
      (versions) => !isGone && setSent(versions),
      () => undefined,
    );
    return () => {
      isGone = true;
    };
  }, [type, id, data.status, isWaiting]);
  return sent;
}

function Preview({ entity }: { entity: Printed }) {
  const { type, id, data } = entity;
  const sent = useSentVersions(entity);
  /** Empty for the way it is now. */
  const [chosen, setChosen] = useState("");
  const now = "validUntil" in data ? data : undefined;
  const isOpen = now?.status === "draft" || now?.status === "revised";
  const versions = [
    ...(isOpen ? [{ value: "", label: t("Version {n}, not sent yet", { n: now.version }) }] : []),
    ...sent.toReversed().map((each, index) => ({
      value: index === 0 && !isOpen ? "" : String(each.sequence),
      label: t("Version {n}, sent {day}", { n: each.version, day: shortDay(each.on) }),
    })),
  ];
  const isNow = !chosen;
  const layout = useLayout(entity);
  const version = useVersionOf(entity as LocalEntity, entity as LocalEntity);
  const { pages, failure, isOld } = useDrawnPages(
    pagesOf({ type, id }, chosen),
    `${version},${layout.version}`,
  );
  const schema = useManifest(layout.asset?.data.templateRelease);
  // What the customer has is the way it was. Until then, everybody can still change how it looks.
  const canChange = isNow && (type === "proposal" ? isOpen : data.status === "draft");
  const problems = (canChange && pages?.problems) || [];
  return (
    <>
      <PanelHeader>
        <PanelTitle className="truncate pr-10">
          {pages?.name ?? titleOf(entity as LocalEntity)}
        </PanelTitle>
        {versions.length > 1 && (
          <Select items={versions} value={chosen} onValueChange={(value) => setChosen(value ?? "")}>
            <SelectTrigger size="sm" aria-label={t("Version")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {versions.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </PanelHeader>
      {canChange && (
        <div className="flex flex-col gap-3 px-6 pt-1 pb-4">
          <LayoutPicker layout={layout} />
          <Problems
            problems={problems}
            schema={typeof schema === "object" ? (schema.schema as ConfigNode) : undefined}
            config={layout.asset?.data.config}
          />
          {layout.problem && <FieldError>{layout.problem}</FieldError>}
        </div>
      )}
      {pages ? (
        <div className={cn("contents transition-opacity", isOld && "*:opacity-60")}>
          <PageStack pages={pages.pages} />
        </div>
      ) : (
        <div className="flex-1 bg-muted/60 p-4 sm:p-6">
          {failure ? (
            <p role="alert" className="py-8 text-center text-muted-foreground text-sm">
              {failure}
            </p>
          ) : (
            <Skeleton className="aspect-[210/297] w-full" />
          )}
        </div>
      )}
      <PanelFooter>
        <LinkButton href={pdfOf({ type, id }, chosen)} target="_blank" rel="noreferrer">
          <DownloadIcon data-icon="inline-start" />
          {t("Download PDF")}
        </LinkButton>
      </PanelFooter>
    </>
  );
}

/** How it looks: the way the settings say, or something else for just this one, which can then say more. */
function LayoutPicker({ layout }: { layout: Layout }) {
  const { options, current, choose, isBusy, asset } = layout;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Select
        items={options}
        value={current}
        onValueChange={(value) => value !== null && void choose(value)}
      >
        <SelectTrigger
          size="sm"
          aria-label={t("Layout")}
          disabled={isBusy}
          className="min-w-0 max-w-72 flex-[1_1_10rem]"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          {options.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isBusy && <Spinner />}
      {asset && !isBusy && (
        <LinkButton size="sm" variant="outline" href={hrefOf(asset)}>
          <PencilLineIcon data-icon="inline-start" />
          {t("Edit")}
        </LinkButton>
      )}
    </div>
  );
}
