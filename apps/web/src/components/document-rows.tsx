import type { LocalEntity } from "@unite/sync";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { memo, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsPhone } from "@/hooks/use-mobile";
import { useSteady } from "@/hooks/use-steady";
import { useEntity } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { CreateDialog } from "./create-record";
import { DocumentIcon } from "./document-icon";
import { DocumentList } from "./document-list";
import { Visitors } from "./presence";
import { SortableRow } from "./sortable-rows";
import { PersonOf } from "./value";

interface DocumentRowsProps {
  documents: readonly LocalEntity[];
  /** Added to the links, to keep the filter of the page. */
  search: string;
  /** Whether these are only the ones somebody is looking for. They say what they are inside of. */
  isFound?: boolean;
  depths?: ReadonlyMap<string, number>;
  /** How many are directly inside of each document that has any. */
  inside?: ReadonlyMap<string, number>;
  folded?: ReadonlySet<string>;
  onFold?: (id: string, isFolded: boolean) => void;
}

/** Documents, and who edited them last. What they belong to is in the table. Needs `SortableRows` around it to move them. */
export function DocumentRows({
  documents,
  search,
  isFound = false,
  depths,
  inside,
  folded,
  onFold,
}: DocumentRowsProps) {
  const { shown, hidden, showMore } = useSteady(documents);
  const [addingTo, setAddingTo] = useState<string>();
  const add = useCallback((id: string) => setAddingTo(id), []);
  const isPhone = useIsPhone();
  const more = hidden > 0 && (
    <Button variant="ghost" size="sm" onClick={showMore}>
      {t("Show more ({n})", { n: hidden })}
    </Button>
  );
  if (isPhone) {
    return (
      <div className="flex min-w-0 flex-col items-start gap-2">
        <DocumentList
          documents={shown}
          search={search}
          isFound={isFound}
          depths={depths}
          inside={inside}
          folded={folded}
          onFold={onFold}
        />
        {more}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      {/* The rows are rounded, so what they are called starts where everything else on the page does. */}
      <div className="-mx-2 w-[calc(100%+1rem)]">
        <Table aria-label={t("Documents")}>
          {/* A tree needs no head to be understood, except by those who cannot see it. */}
          <TableHeader className="sr-only">
            <TableRow>
              {!isFound && (
                <TableHead>
                  <span className="sr-only">{t("Move")}</span>
                </TableHead>
              )}
              <TableHead>{t("Title")}</TableHead>
              <TableHead>{t("Edited")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("Add")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((document) => (
              <DocumentRow
                key={document.id}
                document={document}
                search={search}
                isFound={isFound}
                depth={depths?.get(document.id) ?? 0}
                hasInside={inside?.has(document.id) ?? false}
                isFolded={folded?.has(document.id) ?? false}
                onFold={onFold}
                onAdd={add}
              />
            ))}
          </TableBody>
        </Table>
      </div>
      {more}
      {addingTo && (
        <CreateDialog
          type="document"
          preset={{ parentId: addingTo }}
          open
          onOpenChange={(open) => !open && setAddingTo(undefined)}
        />
      )}
    </div>
  );
}

interface DocumentRowProps {
  document: LocalEntity;
  search: string;
  isFound: boolean;
  depth: number;
  hasInside: boolean;
  isFolded: boolean;
  onFold: DocumentRowsProps["onFold"];
  onAdd: (id: string) => void;
}

/** Deeper ones are not indented any further, so that there is room for the title. */
const MAX_INDENT = 10;

/** Without any lines, as on a phone: how far something is indented says enough. */
const rowStyle =
  "cursor-pointer border-0 not-hover:bg-transparent has-aria-expanded:not-hover:bg-transparent [&>td]:py-0.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl";

const DocumentRow = memo(function DocumentRow(props: DocumentRowProps) {
  const { document, search, isFound, depth, hasInside, isFolded, onFold, onAdd } = props;
  const { id, updatedAt, updatedBy } = document;
  const title = titleOf(document) || t("Untitled");
  const cells = (
    <>
      <TableCell className="w-full max-w-0 pl-1">
        <span className="flex h-9 items-center">
          <span className="shrink-0" style={{ width: `${Math.min(depth, MAX_INDENT) * 1.5}rem` }} />
          {hasInside ? (
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground aria-expanded:not-hover:bg-transparent"
              aria-expanded={!isFolded}
              aria-label={t("Inside {title}", { title })}
              onClick={() => onFold?.(id, !isFolded)}
            >
              <ChevronRightIcon className={cn("transition-transform", !isFolded && "rotate-90")} />
            </Button>
          ) : (
            !isFound && <span className="w-6 shrink-0" />
          )}
          <a
            href={hrefOf(document) + search}
            className="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-lg px-1.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <DocumentIcon document={document} hasInside={hasInside} className="text-base" />
            <span className={cn("truncate", (depth === 0 || isFound) && "font-medium")}>
              {title}
            </span>
            <Visitors id={id} />
            {isFound && <Around document={document as LocalEntity<"document">} />}
          </a>
        </span>
      </TableCell>
      <TableCell className="text-muted-foreground">
        <span className="flex items-center gap-2">
          <PersonOf id={updatedBy} />
          <Ago at={updatedAt} className="min-w-24 text-xs" />
        </span>
      </TableCell>
      <TableCell className="w-8 pl-0">
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground focus-visible:opacity-100 group-hover/row:opacity-100 pointer-fine:opacity-0"
          aria-label={t("New document inside {title}", { title })}
          onClick={() => onAdd(id)}
        >
          <PlusIcon />
        </Button>
      </TableCell>
    </>
  );
  if (isFound)
    return (
      <TableRow data-record={id} {...opensLink} className={cn("group/row", rowStyle)}>
        {cells}
      </TableRow>
    );
  return (
    <SortableRow id={id} name={title} className={rowStyle}>
      {cells}
    </SortableRow>
  );
});

/** What a document is inside of, where the outline does not show it. */
function Around({ document }: { document: LocalEntity<"document"> }) {
  const parent = useEntity(document.data.parentId, "document");
  return (
    parent && (
      <span className="truncate text-muted-foreground">
        {t("in {title}", { title: titleOf(parent) })}
      </span>
    )
  );
}
