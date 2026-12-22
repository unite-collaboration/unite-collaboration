import { TRASH_DAYS } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { titleOf, typeNames } from "./links";
import { Badge } from "./presence";
import { Thumbnail } from "./thumbnail";
import { useTrash } from "./use-trash";

export function Trash() {
  const { items, restore, erase } = useTrash();
  const [toErase, setToErase] = useState<string[]>([]);
  const only = toErase.length === 1 && items.find(({ entity }) => entity.id === toErase[0]);

  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-4 p-4 text-sm">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-medium">Trash</h2>
        {items.length > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setToErase(items.map(({ entity }) => entity.id))}
          >
            Empty trash
          </Button>
        )}
      </header>
      <p className="text-muted-foreground">
        What was deleted stays here for {TRASH_DAYS} days, together with what belongs to it. After
        that, it is gone for good.
      </p>
      {items.length === 0 && <p className="mt-16 text-center">The trash is empty.</p>}
      <ul aria-label="Deleted" className="grid gap-2 empty:hidden">
        {items.map(({ entity, deletedBy, daysLeft }) => (
          <li
            key={entity.id}
            className="flex flex-wrap items-center gap-3 rounded-2xl p-3 ring-1 ring-foreground/10"
          >
            {entity.type === "file" && (
              <Thumbnail file={entity as LocalEntity<"file">} className="size-12 rounded-lg" />
            )}
            <span className="grid min-w-40 flex-1 gap-1">
              <span className="break-words font-medium">{titleOf(entity)}</span>
              <span className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
                {typeNames[entity.type]}
                <span className={daysLeft <= 3 ? "text-destructive" : undefined}>
                  {describeRest(daysLeft)}
                </span>
                {deletedBy && <Badge actor={deletedBy} />}
              </span>
            </span>
            <Button variant="outline" size="sm" onClick={() => restore(entity)}>
              Restore
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setToErase([entity.id])}>
              Delete now
            </Button>
          </li>
        ))}
      </ul>
      <Dialog open={toErase.length > 0} onOpenChange={(open) => !open && setToErase([])}>
        <DialogContent>
          <DialogTitle>
            Delete {only ? `“${titleOf(only.entity)}”` : `${toErase.length} records`} for good?
          </DialogTitle>
          <DialogDescription>
            Everything in it, the comments and the history are removed for everyone. This cannot be
            undone.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToErase([])}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                erase(items.map(({ entity }) => entity).filter(({ id }) => toErase.includes(id)));
                setToErase([]);
              }}
            >
              Delete for good
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function describeRest(days: number) {
  if (days === 0) return "Goes any moment";
  return days === 1 ? "1 day left" : `${days} days left`;
}
