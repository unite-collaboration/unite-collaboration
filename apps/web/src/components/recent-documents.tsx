import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsPhone } from "@/hooks/use-mobile";
import { type PreviewLine, usePreview } from "@/hooks/use-preview";
import { useSync } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { useOutline, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { PersonOf } from "./value";

const MAX_CARDS = 4;

/** What people have worked on last, recognised by what is written there. */
export function RecentDocuments({ documents }: { documents: readonly LocalEntity[] }) {
  // Texts opened before everything was loaded anew are no longer up to date.
  const { resets } = useSync();
  const recent = useMemo(
    () => documents.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_CARDS),
    [documents],
  );
  if (useIsPhone()) return <RecentOnPhone documents={recent} />;
  return (
    <ul
      aria-label={t("Edited last")}
      // One row, with as many cards as there is room for.
      className="-mx-4 grid auto-rows-[0] grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] grid-rows-1 gap-x-3 overflow-hidden px-4 py-1"
    >
      {recent.map((document) => (
        <li key={`${document.id} ${resets}`} data-record={document.id}>
          <DocumentCard document={document} />
        </li>
      ))}
    </ul>
  );
}

/** Low, so that the outline below is in sight: only what it takes to find what somebody has just been working on. */
const RecentOnPhone = ({ documents }: { documents: readonly LocalEntity[] }) => (
  <section aria-labelledby="edited-last" className="flex flex-col gap-2">
    <h2 id="edited-last" className="font-medium text-muted-foreground text-sm">
      {t("Edited last")}
    </h2>
    <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto overflow-y-hidden px-4">
      {documents.map((document) => (
        <li key={document.id} data-record={document.id} className="flex w-[42%] shrink-0">
          <RecentTile document={document} />
        </li>
      ))}
    </ul>
  </section>
);

function RecentTile({ document }: { document: LocalEntity }) {
  return (
    <a
      href={hrefOf(document)}
      style={useOutline(document.id)}
      className="flex min-w-0 flex-1 flex-col justify-between gap-1 rounded-2xl border bg-card px-3 py-2.5 outline-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="wrap-anywhere line-clamp-2 font-medium text-sm">
        <RecordTitle entity={document} />
      </span>
      <Ago at={document.updatedAt} className="truncate text-muted-foreground text-xs" />
    </a>
  );
}

function DocumentCard({ document }: { document: LocalEntity }) {
  const { id, updatedAt, updatedBy } = document;
  const lines = usePreview("document", id);
  return (
    <a
      href={hrefOf(document)}
      style={useOutline(id)}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card text-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex h-32 flex-col overflow-hidden bg-muted/50 px-5 pt-5" aria-hidden="true">
        <span className="flex-1 overflow-hidden rounded-t-lg border border-b-0 bg-card px-3 pt-3 transition-transform group-hover:-translate-y-1 motion-reduce:transform-none dark:bg-background">
          <Preview lines={lines} />
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-1.5 border-t p-3">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">
            <RecordTitle entity={document} />
          </span>
          <Visitors id={id} />
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
          <PersonOf id={updatedBy} />
          <Ago at={updatedAt} className="truncate" />
        </span>
      </span>
    </a>
  );
}

/** The beginning of the text, small. Lines stand for what has not been written yet. */
function Preview({ lines }: { lines: PreviewLine[] | undefined }) {
  if (!lines) return null;
  if (!lines.length) {
    return (
      <span className="flex flex-col gap-2 pt-1">
        {["w-1/2", "w-full", "w-5/6", "w-11/12"].map((width) => (
          <Skeleton key={width} className={cn("h-1.5 animate-none", width)} />
        ))}
      </span>
    );
  }
  return (
    <span className="mask-b-from-40% flex h-full flex-col gap-1 overflow-hidden text-[0.625rem] text-muted-foreground leading-snug">
      {lines.map(({ id, kind, text }) => (
        <span
          key={id}
          className={cn(
            "line-clamp-2 shrink-0",
            kind === "heading" && "font-semibold text-foreground text-xs",
            kind === "item" &&
              "pl-2.5 before:-ml-2.5 before:inline-block before:w-2.5 before:content-['•']",
          )}
        >
          {text}
        </span>
      ))}
    </span>
  );
}
