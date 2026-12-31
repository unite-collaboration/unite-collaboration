import type { PdfPages, SentVersion } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { DownloadIcon, FileTextIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useSaving } from "@/hooks/use-saving";
import { request } from "@/lib/api";
import { shortDay } from "@/lib/fields";
import { pagesOf, pdfOf } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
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
  const isWaiting = useSaving().pendingCount > 0;
  const [shown, setShown] = useState<PdfPages>();
  const [problem, setProblem] = useState("");
  // The server draws it, so it has to know first what was written here.
  useEffect(() => {
    if (isWaiting) return;
    let isGone = false;
    setShown(undefined);
    request<PdfPages>("GET", pagesOf({ type, id }, chosen)).then(
      (pages) => {
        if (isGone) return;
        setShown(pages);
        setProblem("");
      },
      (error: Error) => !isGone && setProblem(error.message),
    );
    return () => {
      isGone = true;
    };
  }, [type, id, chosen, isWaiting]);
  return (
    <>
      <PanelHeader>
        <PanelTitle className="truncate pr-10">
          {shown?.name ?? titleOf(entity as LocalEntity)}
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
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-muted/60 p-4 sm:p-6">
        {shown?.pages.map((page, index) => (
          <img
            key={page}
            src={`data:image/webp;base64,${page}`}
            alt={t("Page {n}", { n: index + 1 })}
            className="w-full rounded-lg shadow-sm ring-1 ring-foreground/10"
          />
        ))}
        {!shown && !problem && <Skeleton className="aspect-[210/297] w-full" />}
        {problem && (
          <p role="alert" className="py-8 text-center text-muted-foreground text-sm">
            {problem}
          </p>
        )}
      </div>
      <PanelFooter>
        <LinkButton href={pdfOf({ type, id }, chosen)} target="_blank" rel="noreferrer">
          <DownloadIcon data-icon="inline-start" />
          {t("Download PDF")}
        </LinkButton>
      </PanelFooter>
    </>
  );
}
