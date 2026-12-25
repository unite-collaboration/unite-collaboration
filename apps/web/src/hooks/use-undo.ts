import type { LocalEntity, SyncClient } from "@unite/sync";
import { useEffect } from "react";
import { toast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useClient } from "./use-sync";

/** Says what was done, with a button to take it back. */
export function offerUndo(title: string, undo: () => void) {
  const note = toast.add({
    title,
    actionProps: {
      children: t("Undo"),
      onClick: () => {
        undo();
        toast.close(note);
      },
    },
  });
}

const isWriting = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

/** Takes back what somebody did last, or does it again, and says what it was about: it may not be in sight. */
export async function takeBack(client: SyncClient, isRedo = false) {
  const about: LocalEntity | undefined = await (isRedo ? client.redo() : client.undo());
  if (!about) return toast.add({ title: isRedo ? t("Nothing to redo") : t("Nothing to undo") });
  const title = titleOf(about);
  toast.add({
    title: isRedo ? t("Done again: {title}", { title }) : t("Undone: {title}", { title }),
  });
}

/** ⌘Z, except where somebody writes: there, it is about the text. */
export function useUndoKeys() {
  const client = useClient();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const isAsked = (event.metaKey || event.ctrlKey) && !event.altKey;
      const key = event.key.toLowerCase();
      if (!isAsked || (key !== "z" && key !== "y") || event.defaultPrevented) return;
      if (isWriting(event.target)) return;
      event.preventDefault();
      void takeBack(client, key === "y" || event.shiftKey);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [client]);
}
