import type { LocalEntity } from "@unite/sync";
import { StarIcon } from "lucide-react";
import { useId, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useFavorites } from "@/hooks/use-favorites";
import { useIsPhone } from "@/hooks/use-mobile";
import { type PreviewLine, usePreview } from "@/hooks/use-preview";
import { useSync } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { useOpened } from "@/lib/opened";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { DocumentIcon } from "./document-icon";
import { useOutline, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { PersonOf } from "./value";

const MAX_CARDS = 4;
/** With only a few documents, those that were used last are in sight anyway. */
const MIN_FOR_RECENT = 5;

/**
 * What somebody wants to have at hand: their favorites, and below them what people have worked on last, recognised by what is
 * written there. On a phone, both are in one low row, with what was opened last on this device.
 */
export function RecentDocuments({ documents }: { documents: readonly LocalEntity[] }) {
  // Texts opened before everything was loaded anew are no longer up to date.
  const { resets } = useSync();
  const isPhone = useIsPhone();
  const favorites = useFavorites(documents);
  const opened = useOpened();
  const edited = useMemo(
    () => documents.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [documents],
  );
  const hasEnough = documents.length >= MIN_FOR_RECENT;
  if (isPhone) {
    const byId = new Map(documents.map((document) => [document.id, document]));
    const used = new Set([...opened.flatMap((id) => byId.get(id) ?? []), ...edited]);
    for (const favorite of favorites) used.delete(favorite);
    const recent = hasEnough ? [...used].slice(0, MAX_CARDS) : [];
    const title = !favorites.length
      ? t("Used last")
      : recent.length
        ? t("Favorites and used last")
        : t("Favorites");
    return <Tiles title={title} favorites={favorites} recent={recent} />;
  }
  return (
    <>
      <Tiles title={t("Favorites")} favorites={favorites} />
      {hasEnough && (
        <ul
          aria-label={t("Edited last")}
          // One row, with as many cards as there is room for. The others end up in a row without height, right where the list is cut off.
          className="-mx-4 -mb-1 grid auto-rows-[0] grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] grid-rows-[auto_0] gap-x-3 gap-y-2 overflow-hidden px-4 pt-1"
        >
          {edited.slice(0, MAX_CARDS).map((document) => (
            <li key={`${document.id} ${resets}`} data-record={document.id}>
              <DocumentCard document={document} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface TilesProps {
  title: string;
  favorites: readonly LocalEntity[];
  recent?: readonly LocalEntity[];
}

/** Low, so that the outline below is in sight. On a phone they are swiped, elsewhere there is room for all of them. */
function Tiles({ title, favorites, recent = [] }: TilesProps) {
  const id = useId();
  if (!favorites.length && !recent.length) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="font-medium text-muted-foreground text-sm">
        {title}
      </h2>
      <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto overflow-y-hidden px-4 md:flex-wrap">
        {[...favorites, ...recent].map((document, index) => (
          <li key={document.id} data-record={document.id} className="flex w-32 shrink-0 md:w-40">
            <Tile document={document} hasStar={index < favorites.length} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tile({ document, hasStar }: { document: LocalEntity; hasStar: boolean }) {
  return (
    <a
      href={hrefOf(document)}
      style={useOutline(document.id)}
      className="lifts flex min-w-0 flex-1 flex-col gap-2 rounded-2xl border bg-card p-3 outline-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex items-start justify-between">
        <DocumentIcon document={document} className="size-6 justify-start text-xl" />
        {hasStar && (
          <StarIcon
            role="img"
            aria-label={t("Favorite")}
            className="size-3.5 fill-current text-muted-foreground"
          />
        )}
      </span>
      <span className="wrap-anywhere line-clamp-2 font-medium text-sm leading-snug">
        {titleOf(document) || t("Untitled")}
      </span>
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
