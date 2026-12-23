import { displayName, TRASH_DAYS } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Thumbnail } from "@/components/thumbnail";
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
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { useActors } from "@/hooks/use-sync";
import { useTrash } from "@/hooks/use-trash";
import { titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function TrashPage() {
  const { items, restore, erase } = useTrash();
  const actors = useActors();
  const [toErase, setToErase] = useState<string[]>([]);
  const only = toErase.length === 1 && items.find(({ entity }) => entity.id === toErase[0]);
  const all = items.map(({ entity }) => entity);

  return (
    <Page
      title="Trash"
      layout="narrow"
      actions={
        items.length > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setToErase(all.map(({ id }) => id))}
          >
            Empty trash
          </Button>
        )
      }
    >
      {items.length === 0 ? (
        <Nothing icon={Trash2Icon} title="The trash is empty">
          What is deleted stays here for {TRASH_DAYS} days and can be restored.
        </Nothing>
      ) : (
        <p className="text-muted-foreground text-sm">
          What was deleted stays here for {TRASH_DAYS} days, together with what belongs to it. After
          that, it is gone for good.
        </p>
      )}
      <ItemGroup aria-label="Deleted" className="empty:hidden">
        {items.map(({ entity, deletedBy, daysLeft }) => (
          <Item key={entity.id} role="listitem" variant="outline" size="xs">
            <Picture entity={entity} />
            <ItemContent className="min-w-40">
              <ItemTitle>{titleOf(entity)}</ItemTitle>
              <ItemDescription>
                {typeNames[entity.type]}
                {deletedBy && `, deleted by ${displayName(deletedBy, actors)}`}.{" "}
                <span className={cn(daysLeft <= 3 && "text-destructive")}>
                  {describeRest(daysLeft)}
                </span>
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button variant="outline" size="sm" onClick={() => restore(entity)}>
                <RotateCcwIcon data-icon="inline-start" />
                Restore
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${titleOf(entity)} now`}
                onClick={() => setToErase([entity.id])}
              >
                <Trash2Icon />
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      <AlertDialog open={toErase.length > 0} onOpenChange={(open) => !open && setToErase([])}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {only ? `“${titleOf(only.entity)}”` : `${toErase.length} records`} for good?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Everything in it, the comments and the history are removed for everyone. This cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                erase(all.filter(({ id }) => toErase.includes(id)));
                setToErase([]);
              }}
            >
              Delete for good
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

function Picture({ entity }: { entity: LocalEntity }) {
  const Icon = typeIcons[entity.type];
  return entity.type === "file" ? (
    <ItemMedia>
      <Thumbnail file={entity as LocalEntity<"file">} className="size-10" />
    </ItemMedia>
  ) : (
    <ItemMedia variant="icon">{Icon && <Icon aria-hidden="true" />}</ItemMedia>
  );
}

function describeRest(days: number) {
  if (days === 0) return "Goes any moment";
  return days === 1 ? "1 day left" : `${days} days left`;
}
