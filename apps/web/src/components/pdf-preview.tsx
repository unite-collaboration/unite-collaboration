import type { PdfPages } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { DownloadIcon, FileTextIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSaving } from "@/hooks/use-saving";
import { request } from "@/lib/api";
import { pagesOf, pdfOf } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { LinkButton } from "./link-button";
import { Panel, PanelContent, PanelFooter, PanelHeader, PanelTitle } from "./panel";

type Printed = LocalEntity<"proposal" | "invoice">;

/** What the customer gets, to look at and to save. */
export function PdfButton({ entity }: { entity: Printed }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={t("Show PDF")}
        onClick={() => setIsOpen(true)}
      >
        <FileTextIcon data-icon="inline-start" />
        PDF
      </Button>
      <Panel open={isOpen} onOpenChange={setIsOpen}>
        <PanelContent className="data-[side=right]:sm:max-w-3xl" isTall>
          <Preview entity={entity} />
        </PanelContent>
      </Panel>
    </>
  );
}

function Preview({ entity }: { entity: Printed }) {
  const { type, id } = entity;
  const isWaiting = useSaving().pendingCount > 0;
  const [shown, setShown] = useState<PdfPages>();
  const [problem, setProblem] = useState("");
  // The server draws it, so it has to know first what was written here.
  useEffect(() => {
    if (isWaiting) return;
    let isGone = false;
    request<PdfPages>("GET", pagesOf({ type, id })).then(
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
  }, [type, id, isWaiting]);
  return (
    <>
      <PanelHeader>
        <PanelTitle className="truncate pr-10">
          {shown?.name ?? titleOf(entity as LocalEntity)}
        </PanelTitle>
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
        <LinkButton href={pdfOf({ type, id }, true)} target="_blank" rel="noreferrer">
          <DownloadIcon data-icon="inline-start" />
          {t("Download PDF")}
        </LinkButton>
      </PanelFooter>
    </>
  );
}
