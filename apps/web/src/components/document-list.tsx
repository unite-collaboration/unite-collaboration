import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { LocalEntity } from "@unite/sync";
import { ChevronRightIcon } from "lucide-react";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { useEntity } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { DocumentIcon } from "./document-icon";
import { useOutline, Visitors } from "./presence";

interface DocumentListProps {
  documents: readonly LocalEntity[];
  search: string;
  /** Whether these are only the ones somebody is looking for. They say what they are inside of. */
  isFound: boolean;
  depths?: ReadonlyMap<string, number> | undefined;
  /** How many are directly inside of each document that has any. */
  inside?: ReadonlyMap<string, number> | undefined;
  folded?: ReadonlySet<string> | undefined;
  onFold?: ((id: string, isFolded: boolean) => void) | undefined;
}

/**
 * The outline on a phone, where a title needs all the room there is. Whatever else can be done with a document is in the menu of a
 * finger that rests, and one that moves after a moment moves the document. Needs `SortableRows` around it, except for `isFound`.
 */
export function DocumentList({ documents, isFound, depths, inside, ...props }: DocumentListProps) {
  const { search, folded, onFold } = props;
  const Row = isFound ? FoundRow : SortableRow;
  return (
    <ul aria-label={t("Documents")} className="-mx-2 w-[calc(100%+1rem)]">
      {documents.map((document) => (
        <Row
          key={document.id}
          document={document}
          search={search}
          isFound={isFound}
          depth={depths?.get(document.id) ?? 0}
          count={inside?.get(document.id) ?? 0}
          isFolded={folded?.has(document.id) ?? false}
          onFold={onFold}
        />
      ))}
    </ul>
  );
}

interface RowProps extends Pick<DocumentListProps, "search" | "isFound" | "onFold"> {
  document: LocalEntity;
  depth: number;
  count: number;
  isFolded: boolean;
}

const rowStyle = "group/row relative flex cursor-pointer rounded-xl";

const FoundRow = memo(function FoundRow(props: RowProps) {
  return (
    <li data-record={props.document.id} {...opensLink} className={rowStyle}>
      <Content {...props} />
    </li>
  );
});

const SortableRow = memo(function SortableRow(props: RowProps) {
  const { id } = props.document;
  const { attributes, listeners, transform, transition, isDragging, ...sortable } = useSortable({
    id,
  });
  return (
    <li
      ref={sortable.setNodeRef}
      data-record={id}
      {...opensLink}
      {...listeners}
      className={cn(rowStyle, "touch-manipulation", isDragging && "z-10 bg-muted")}
      // Rows only go up and down. How far to the side is told by the indentation.
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}
    >
      <Content
        {...props}
        linkRef={sortable.setActivatorNodeRef}
        describedBy={attributes["aria-describedby"]}
      />
    </li>
  );
});

/** Deeper ones are not indented any further, so that there is room for the title. */
const MAX_INDENT = 5;

interface ContentProps extends RowProps {
  /** What has the focus when a document is moved with the keyboard, and how that works. */
  linkRef?: (element: HTMLElement | null) => void;
  describedBy?: string;
}

/** Without any lines: how far something is indented says enough. */
function Content({ document, search, isFound, depth, count, isFolded, ...props }: ContentProps) {
  const { onFold, linkRef, describedBy } = props;
  const { id } = document;
  const title = titleOf(document) || t("Untitled");
  return (
    <div
      className="flex min-h-11 min-w-0 flex-1 items-stretch"
      style={{ paddingLeft: `${Math.min(depth, MAX_INDENT) * 1.375}rem` }}
    >
      {count > 0 ? (
        // As high as the row: next to it, a finger would open the document instead.
        <Button
          variant="ghost"
          aria-expanded={!isFolded}
          aria-label={t("Inside {title}", { title })}
          className="-mr-2 z-10 h-auto w-11 shrink-0 items-start self-stretch rounded-xl p-0 pt-3.5 pr-2 text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent"
          onClick={() => onFold?.(id, !isFolded)}
        >
          <ChevronRightIcon className={cn("transition-transform", !isFolded && "rotate-90")} />
        </Button>
      ) : (
        <span className={cn("shrink-0", isFound ? "w-2" : "w-9")} />
      )}
      <span
        style={useOutline(id)}
        className="flex min-w-0 flex-1 items-start gap-2.5 rounded-xl py-2.5 pr-2"
      >
        <DocumentIcon document={document} hasInside={count > 0} className="mt-0.5 text-lg" />
        <span className="flex min-w-0 flex-1 flex-col">
          <a
            ref={linkRef}
            aria-describedby={describedBy}
            href={hrefOf(document) + search}
            draggable={false}
            className={cn(
              "wrap-anywhere line-clamp-3 rounded-sm text-base leading-snug outline-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50",
              // What is inside of others stands back a little, besides being indented.
              (depth === 0 || isFound) && "font-medium",
            )}
          >
            {title}
          </a>
          {isFound && <Around document={document as LocalEntity<"document">} />}
        </span>
        <Visitors id={id} />
      </span>
    </div>
  );
}

/** Where a document is, if the outline does not show it. */
function Around({ document }: { document: LocalEntity<"document"> }) {
  const parent = useEntity(document.data.parentId, "document");
  return (
    parent && (
      <span className="truncate text-muted-foreground text-xs">
        {t("in {title}", { title: titleOf(parent) })}
      </span>
    )
  );
}
