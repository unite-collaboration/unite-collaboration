import { FileInputIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRunNotes, useSortIn, useStart } from "@/hooks/use-automations";
import { onFilesInApp } from "@/lib/app";
import { templates } from "@/lib/automation-templates";
import { t } from "@/lib/i18n";
import { CreateDialog } from "./create-record";
import { toast } from "./ui/toast";

const template = templates.find(({ data }) => data.recordType === "file");

/**
 * Files for which nobody has said where they belong: dropped anywhere on the page, onto the icon of the app, or shared with
 * it. Wherever something takes files by itself, they go there.
 */
export function FileInbox() {
  const [isOver, setIsOver] = useState(false);
  /** The file that is there already, while somebody makes an automation for it. */
  const [offered, setOffered] = useState<string>();
  const start = useStart();
  const sortIn = useSortIn(setOffered);
  useRunNotes();

  // Reading takes a while: what counts is what is there by then.
  const latest = useRef(sortIn);
  useEffect(() => {
    latest.current = sortIn;
  }, [sortIn]);
  useEffect(
    () =>
      onFilesInApp(
        (files) => void latest.current(files),
        (names) =>
          toast.add({
            type: "error",
            title: t("This file could not be read."),
            description: names.join(", "),
          }),
      ),
    [],
  );

  const isForUs = useCallback(
    (event: DragEvent) => !event.defaultPrevented && event.dataTransfer?.types.includes("Files"),
    [],
  );
  useEffect(() => {
    const over = (event: DragEvent) => {
      const isOurs = isForUs(event) === true && !isBehindDialog();
      setIsOver(isOurs);
      if (isOurs) event.preventDefault();
    };
    // Between two elements, nothing is left. Only at the edge of the window.
    const leave = (event: DragEvent) => !event.relatedTarget && setIsOver(false);
    const drop = (event: DragEvent) => {
      setIsOver(false);
      if (!isForUs(event)) return;
      // Otherwise the browser leaves the page and opens the file.
      event.preventDefault();
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length && !isBehindDialog()) void sortIn(files);
    };
    const end = () => setIsOver(false);
    addEventListener("dragover", over);
    addEventListener("dragleave", leave);
    addEventListener("drop", drop);
    // What takes files by itself keeps it from us.
    addEventListener("drop", end, true);
    return () => {
      removeEventListener("dragover", over);
      removeEventListener("dragleave", leave);
      removeEventListener("drop", drop);
      removeEventListener("drop", end, true);
    };
  }, [isForUs, sortIn]);

  return (
    <>
      {isOver && (
        <div
          role="status"
          className="pointer-events-none fixed inset-3 z-50 flex items-end justify-center rounded-3xl border-2 border-ring border-dashed bg-background/40 pb-10"
        >
          <span className="flex items-center gap-2 rounded-full bg-popover px-4 py-2 font-medium text-popover-foreground text-sm shadow-lg ring-1 ring-foreground/5">
            <FileInputIcon aria-hidden="true" className="size-4" />
            {t("Let go to add it to unite")}
          </span>
        </div>
      )}
      {offered && template && (
        <CreateDialog
          type="automation"
          template={template}
          open
          onOpenChange={(open) => !open && setOffered(undefined)}
          onCreated={(id) => void start(id, offered)}
        />
      )}
    </>
  );
}

/** Whoever is in the middle of something else wants the file there, or nowhere. */
const isBehindDialog = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
