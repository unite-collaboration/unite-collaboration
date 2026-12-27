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

/** How many were used last, on a phone, where they are swiped. */
const MAX_TILES = 4;
/** How many cards fit next to each other on a Mac, along with the favorites. */
const MAX_CARDS = 5;
/** One more fills the last row where two are side by side. */
const isOneMore = (index: number, all: number) => index === MAX_CARDS && all === MAX_CARDS + 1;
/** Also with many favorites. */
const MIN_RECENT = 2;
/** With only a few documents, those that were used last are in sight anyway. */
const MIN_FOR_RECENT = 5;

/**
 * What somebody wants to have at hand, in one row: their favorites, then what they opened last on this device, and after that what
 * people have worked on last. Low on a phone, elsewhere with the beginning of the text. Beside the outline, if its container is wide
 * enough, two of them are next to each other and stay in sight.
 */
export function RecentDocuments({ documents }: { documents: readonly LocalEntity[] }) {
  // Texts opened before everything was loaded anew are no longer up to date.
  const { resets } = useSync();
  const isPhone = useIsPhone();
  const favorites = useFavorites(documents);
  const opened = useOpened();
  const id = useId();
  const used = useMemo(() => {
    const byId = new Map(documents.map((document) => [document.id, document]));
    const edited = documents.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return new Set([...opened.flatMap((each) => byId.get(each) ?? []), ...edited]);
  }, [documents, opened]);
  const max = isPhone ? MAX_TILES : Math.max(MIN_RECENT, MAX_CARDS + 1 - favorites.length);
  const recent =
    documents.length >= MIN_FOR_RECENT
      ? [...used].filter((document) => !favorites.includes(document)).slice(0, max)
      : [];
  if (!favorites.length && !recent.length) return null;
  const Card = isPhone ? Tile : PreviewCard;
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-1 @4xl:sticky @4xl:top-[calc(var(--header)+var(--top)+--spacing(4))] @4xl:w-100 @4xl:shrink-0"
    >
      <h2 id={id} className="font-medium text-muted-foreground text-sm">
        {!favorites.length
          ? t("Used last")
          : recent.length
            ? t("Favorites and used last")
            : t("Favorites")}
      </h2>
      <ul className="pointer-coarse:no-scrollbar -mx-4 flex gap-2 overflow-x-auto overflow-y-hidden px-4 py-1 [scrollbar-width:thin] md:gap-3 @4xl:grid @4xl:max-h-[calc(100svh-var(--header)-var(--top)-var(--bottom)-5rem)] @4xl:grid-cols-2 @4xl:overflow-y-auto">
        {[...favorites, ...recent].map((document, index) => (
          <li
            key={`${document.id} ${resets}`}
            data-record={document.id}
            className={cn(
              "flex w-32 shrink-0 md:w-auto md:min-w-44 md:max-w-60 md:flex-1 @4xl:min-w-0 @4xl:max-w-none",
              !isPhone && isOneMore(index, favorites.length + recent.length) && "@max-4xl:hidden",
            )}
          >
            <Card document={document} hasStar={index < favorites.length} />
          </li>
        ))}
      </ul>
    </section>
  );
}

interface CardProps {
  document: LocalEntity;
  hasStar: boolean;
}

const cardStyle =
  "lifts flex min-w-0 flex-1 flex-col rounded-2xl border bg-card outline-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50";

const Star = () => (
  <StarIcon
    role="img"
    aria-label={t("Favorite")}
    className="size-3.5 shrink-0 fill-current text-muted-foreground"
  />
);

function Tile({ document, hasStar }: CardProps) {
  return (
    <a
      href={hrefOf(document)}
      style={useOutline(document.id)}
      className={cn(cardStyle, "gap-2 p-3")}
    >
      <span className="flex items-start justify-between">
        <DocumentIcon document={document} className="size-6 justify-start text-xl" />
        {hasStar && <Star />}
      </span>
      <span className="wrap-anywhere line-clamp-2 font-medium text-sm leading-snug">
        {titleOf(document) || t("Untitled")}
      </span>
    </a>
  );
}

function PreviewCard({ document, hasStar }: CardProps) {
  const { id, updatedAt } = document;
  const lines = usePreview("document", id);
  return (
    <a
      href={hrefOf(document)}
      style={useOutline(id)}
      className={cn(cardStyle, "group overflow-hidden text-sm")}
    >
      <span className="flex h-22 flex-col overflow-hidden bg-muted/50 px-4 pt-4" aria-hidden="true">
        <span className="flex-1 overflow-hidden rounded-t-lg border border-b-0 bg-card px-3 pt-2.5 transition-transform group-hover:-translate-y-1 motion-reduce:transform-none dark:bg-background">
          <Preview lines={lines} />
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-1 border-t px-3 py-2.5">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">
            <RecordTitle entity={document} />
          </span>
          <Visitors id={id} />
          {hasStar && <Star />}
        </span>
        <Ago at={updatedAt} className="truncate text-muted-foreground text-xs" />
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
