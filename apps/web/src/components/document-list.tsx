import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ChevronRightIcon } from "lucide-react";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { useActors, useEntity } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { language, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { useOutline, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";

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
    <ul aria-label={t("Documents")} className="w-full overflow-hidden rounded-2xl border bg-card">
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

const rowStyle = "group/row relative flex cursor-pointer bg-card";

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
      className={cn(rowStyle, "touch-manipulation", isDragging && "z-10 bg-muted shadow-md")}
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
const MAX_INDENT = 4;

interface ContentProps extends RowProps {
  /** What has the focus when a document is moved with the keyboard, and how that works. */
  linkRef?: (element: HTMLElement | null) => void;
  describedBy?: string;
}

function Content({ document, search, isFound, depth, count, isFolded, ...props }: ContentProps) {
  const { onFold, linkRef, describedBy } = props;
  const { id } = document;
  const title = titleOf(document) || t("Untitled");
  return (
    <div
      className="flex min-w-0 flex-1 items-stretch group-not-first/row:border-t"
      style={{ marginLeft: `${1 + Math.min(depth, MAX_INDENT) * 1.25}rem` }}
    >
      <div
        style={useOutline(id)}
        className="my-1 flex min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-lg py-1.5 pr-2"
      >
        <span className="flex items-start gap-2">
          <a
            ref={linkRef}
            aria-describedby={describedBy}
            href={hrefOf(document) + search}
            draggable={false}
            className={cn(
              "wrap-anywhere line-clamp-3 min-w-0 rounded-sm text-base leading-snug outline-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50",
              // What is inside of others stands back a little, besides being indented.
              (depth === 0 || isFound) && "font-medium",
            )}
          >
            <RecordTitle entity={document} />
          </a>
          <Visitors id={id} />
        </span>
        <Facts document={document as LocalEntity<"document">} isFound={isFound} />
      </div>
      {count > 0 && (
        // As high as the row and wider than what people see: next to it, a finger would open the document instead.
        <Button
          variant="ghost"
          aria-expanded={!isFolded}
          aria-label={t("Inside {title}", { title })}
          className="h-auto shrink-0 self-stretch rounded-none px-2 hover:bg-transparent aria-expanded:bg-transparent"
          onClick={() => onFold?.(id, !isFolded)}
        >
          <span className="flex h-8 min-w-13 items-center justify-center gap-1 rounded-full bg-muted px-2.5 font-normal text-muted-foreground text-sm tabular-nums">
            {count}
            <ChevronRightIcon className={cn("transition-transform", !isFolded && "rotate-90")} />
          </span>
        </Button>
      )}
    </div>
  );
}

/** Who was there last, and where it is if the outline does not show it. */
function Facts({ document, isFound }: { document: LocalEntity<"document">; isFound: boolean }) {
  const actors = useActors();
  const parent = useEntity(document.data.parentId, "document");
  const actor = actors.find(({ id }) => id === document.updatedBy);
  return (
    <span className="truncate text-muted-foreground text-xs">
      <Ago at={document.updatedAt} />
      {actor && ` · ${displayName(actor, actors, language)}`}
      {isFound && parent && ` · ${t("in {title}", { title: titleOf(parent) })}`}
    </span>
  );
}
