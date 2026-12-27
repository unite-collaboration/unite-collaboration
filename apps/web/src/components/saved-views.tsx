import type { LocalEntity } from "@unite/sync";
import { BookmarkIcon, CheckIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useSavedViews } from "@/hooks/use-saved-views";
import { t } from "@/lib/i18n";
import { navigate } from "@/lib/route";
import { cn } from "@/lib/utils";

/** What somebody looks at again and again, next to the filters it is made of. */
export function SavedViews({
  className,
  isInMenu = false,
}: {
  className?: string;
  /** On a phone, where it is among the filters and there is room for its name. */
  isInMenu?: boolean;
}) {
  const { views, current, canSave, save, rename, remove } = useSavedViews();
  const [naming, setNaming] = useState<LocalEntity<"view"> | "new">();
  // Without filters and without anything saved, there is nothing to do with it.
  if (!views.length && !canSave) return null;
  const name = current?.data.title;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size={name || isInMenu ? "sm" : "icon-sm"}
              aria-label={name ? t("Saved view: {title}", { title: name }) : t("Saved views")}
              className={cn(!isInMenu && "max-lg:size-8 max-lg:px-0", className)}
            />
          }
        >
          <BookmarkIcon className={cn(name && "fill-current")} />
          {isInMenu ? (
            <span className="min-w-0 truncate">{name ?? t("Saved views")}</span>
          ) : (
            name && <span className="max-w-40 truncate max-lg:hidden">{name}</span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56 max-w-80">
          {views.length > 0 && (
            <DropdownMenuGroup>
              {views.map((view) => (
                <DropdownMenuItem
                  key={view.id}
                  aria-current={view === current || undefined}
                  onClick={() => navigate(view.data.link, { replace: true })}
                >
                  <CheckIcon className={cn(view !== current && "invisible")} />
                  <span className="wrap-anywhere">{view.data.title}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          )}
          {views.length > 0 && (canSave || current) && <DropdownMenuSeparator />}
          <DropdownMenuGroup>
            {canSave && (
              <DropdownMenuItem onClick={() => setNaming("new")}>
                <PlusIcon />
                {t("Save this view…")}
              </DropdownMenuItem>
            )}
            {current && (
              <>
                <DropdownMenuItem onClick={() => setNaming(current)}>
                  <PencilIcon />
                  {t("Rename…")}
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => void remove(current)}>
                  <Trash2Icon />
                  {t("Delete this view")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {naming && (
        <NameDialog
          title={naming === "new" ? t("Save this view") : t("Rename view")}
          name={naming === "new" ? "" : naming.data.title}
          onClose={() => setNaming(undefined)}
          onSave={(title) => void (naming === "new" ? save(title) : rename(naming.id, title))}
        />
      )}
    </>
  );
}

interface NameDialogProps {
  title: string;
  name: string;
  onSave: (name: string) => void;
  onClose: () => void;
}

function NameDialog({ title, name, onSave, onClose }: NameDialogProps) {
  const [value, setValue] = useState(name);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.trim()) return;
    onSave(value.trim());
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {t("With all its filters, on all your devices. Only you see it.")}
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            aria-label={t("Name")}
            placeholder={t("Name")}
            maxLength={100}
            value={value}
            onChange={({ target }) => setValue(target.value)}
          />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("Cancel")}</DialogClose>
            <Button type="submit" disabled={!value.trim()}>
              {t("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
