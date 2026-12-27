import type { LocalEntity } from "@unite/sync";
import { ChevronRightIcon, FileTextIcon, NotebookTextIcon, PlusIcon } from "lucide-react";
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
import { useClient, useEntity } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Ago } from "./ago";
import { CreateDialog } from "./create-record";
import { DocumentList } from "./document-list";
import { Visitors } from "./presence";
import { emojiOf, RecordTitle } from "./record-badge";
import { SortableRow } from "./sortable-rows";
import { TableFrame } from "./table-frame";
import { PersonOf, Value } from "./value";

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

/** Documents, what they belong to, and who edited them last. Needs `SortableRows` around it to move them. */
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
      <TableFrame>
        <Table aria-label={t("Documents")}>
          <TableHeader>
            <TableRow className="*:text-muted-foreground">
              {!isFound && (
                <TableHead>
                  <span className="sr-only">{t("Move")}</span>
                </TableHead>
              )}
              <TableHead>{t("Title")}</TableHead>
              <TableHead>{t("Belongs to")}</TableHead>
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
      </TableFrame>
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

const rowStyle = "cursor-pointer [&>td]:py-1";

const DocumentRow = memo(function DocumentRow(props: DocumentRowProps) {
  const { document, search, isFound, depth, hasInside, isFolded, onFold, onAdd } = props;
  const { id, updatedAt, updatedBy } = document;
  const title = titleOf(document) || t("Untitled");
  const Icon = hasInside ? NotebookTextIcon : FileTextIcon;
  const levels = Array.from({ length: Math.min(depth, MAX_INDENT) }, (_, level) => level);
  const cells = (
    <>
      <TableCell className="w-full max-w-0 pl-1">
        <span className="flex h-9 items-center">
          {levels.map((level) => (
            <span key={level} className="-my-1 flex w-6 shrink-0 justify-center self-stretch">
              <span className="w-px bg-border" />
            </span>
          ))}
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
            {!emojiOf(document) && (
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate font-medium">
              <RecordTitle entity={document} />
            </span>
            <Visitors id={id} />
            {isFound && <Around document={document as LocalEntity<"document">} />}
          </a>
        </span>
      </TableCell>
      <TableCell className="max-w-64">
        <BelongsTo document={document} />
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

const owners = ["projectId", "companyId", "contactId", "aboutId"];

function BelongsTo({ document }: { document: LocalEntity }) {
  const client = useClient();
  const data = document.data as unknown as Record<string, string | null>;
  return (
    <span className="flex items-center gap-3 text-muted-foreground text-xs empty:hidden">
      {owners.map((name) => {
        const owner = client.get(data[name] ?? "");
        const field = fieldOf("document", name);
        const Icon = owner && typeIcons[owner.type];
        if (!owner || !field || !Icon) return null;
        return (
          <a
            key={name}
            href={hrefOf(owner)}
            className="flex min-w-0 items-center gap-1.5 rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="sr-only">{typeNames[owner.type]}: </span>
            <span className="truncate">
              <Value entity={document} field={field} />
            </span>
          </a>
        );
      })}
    </span>
  );
}
