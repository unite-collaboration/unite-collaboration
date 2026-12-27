import { displayName, type EntityType, TRASH_DAYS } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Ago } from "@/components/ago";
import { FilterSelect } from "@/components/filter-select";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Person } from "@/components/presence";
import { TableFrame } from "@/components/table-frame";
import { Thumbnail } from "@/components/thumbnail";
import { Toolbar } from "@/components/toolbar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useActors } from "@/hooks/use-sync";
import { useTrash } from "@/hooks/use-trash";
import { language, locale, n, t } from "@/lib/i18n";
import { titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function TrashPage() {
  const { items, restore, erase } = useTrash();
  const actors = useActors();
  const [only, setOnly] = useState<EntityType | "">("");
  const [toErase, setToErase] = useState<string[]>([]);
  const single = toErase.length === 1 && items.find(({ entity }) => entity.id === toErase[0]);
  const all = items.map(({ entity }) => entity);
  const types = [...new Set(all.map(({ type }) => type))].sort((a, b) =>
    typeNames[a].localeCompare(typeNames[b], locale),
  );
  // The last one of a type may have been restored.
  const type = types.find((each) => each === only);
  const shown = items.filter(({ entity }) => !type || entity.type === type);

  return (
    <Page
      title={t("Trash")}
      actions={
        items.length > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setToErase(all.map(({ id }) => id))}
          >
            {t("Empty trash")}
          </Button>
        )
      }
    >
      {items.length === 0 ? (
        <Nothing icon={Trash2Icon} title={t("The trash is empty")}>
          {t("Deleted records stay here for {n} days.", { n: TRASH_DAYS })}
        </Nothing>
      ) : (
        <>
          <Toolbar>
            <p className="min-w-0 flex-1 basis-64 text-muted-foreground text-sm">
              {t("Stays here for {n} days, then it is gone for good.", { n: TRASH_DAYS })}
            </p>
            {types.length > 1 && (
              <FilterSelect
                label={t("Type")}
                all={t("All types")}
                value={type ?? ""}
                options={types.map((each) => ({
                  value: each,
                  label: typeNames[each],
                  look: <TypeName type={each} />,
                }))}
                onChange={(value) => setOnly(value as EntityType | "")}
              />
            )}
          </Toolbar>
          <TableFrame>
            <Table aria-label={t("Trash")}>
              <TableHeader className="max-sm:sr-only">
                <TableRow className="*:text-muted-foreground">
                  <TableHead>{t("Name")}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t("Type")}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t("Deleted by")}</TableHead>
                  <TableHead className="hidden md:table-cell">{t("Deleted")}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t("Time left")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("Actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map(({ entity, deletedBy, daysLeft }) => (
                  <TableRow key={entity.id}>
                    <TableCell className="w-full max-w-0 min-w-32">
                      <span className="flex items-center gap-2">
                        <Picture entity={entity} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {titleOf(entity) || t("Untitled")}
                          </span>
                          <span className="block text-muted-foreground text-xs sm:hidden">
                            <TimeLeft days={daysLeft} />
                          </span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {typeNames[entity.type]}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {deletedBy && (
                        <span className="flex items-center gap-1.5">
                          <Person actor={deletedBy} />
                          {displayName(deletedBy, actors, language)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      <Ago at={entity.updatedAt} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      <TimeLeft days={daysLeft} />
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center justify-end gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="max-sm:size-8 max-sm:p-0!"
                          onClick={() => restore(entity)}
                        >
                          <RotateCcwIcon data-icon="inline-start" />
                          <span className="max-sm:sr-only">{t("Restore")}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("Delete {title} for good", { title: titleOf(entity) })}
                          title={t("Delete for good")}
                          onClick={() => setToErase([entity.id])}
                        >
                          <Trash2Icon />
                        </Button>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        </>
      )}
      <AlertDialog open={toErase.length > 0} onOpenChange={(open) => !open && setToErase([])}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {single
                ? t("Delete “{title}” for good?", { title: titleOf(single.entity) })
                : t("Delete {n} records for good?", { n: toErase.length })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Everything in it, the comments and the history are removed for everyone. This cannot be undone.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                erase(all.filter(({ id }) => toErase.includes(id)));
                setToErase([]);
              }}
            >
              {t("Delete for good")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

const TimeLeft = ({ days }: { days: number }) => (
  <span className={cn("tabular-nums", days <= 3 && "text-destructive")}>
    {days === 0 ? t("Goes any moment") : n(days, "{n} day", "{n} days")}
  </span>
);

function Picture({ entity }: { entity: LocalEntity }) {
  const Icon = typeIcons[entity.type];
  if (entity.type === "file") {
    return <Thumbnail file={entity as LocalEntity<"file">} className="size-6 rounded-md" />;
  }
  return Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />;
}

function TypeName({ type }: { type: EntityType }) {
  const Icon = typeIcons[type];
  return (
    <span className="flex items-center gap-2 pl-1.5">
      {Icon && <Icon aria-hidden="true" className="text-muted-foreground" />}
      {typeNames[type]}
    </span>
  );
}
