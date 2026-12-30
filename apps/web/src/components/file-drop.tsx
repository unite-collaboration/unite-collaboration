import { TriangleAlertIcon, UploadIcon } from "lucide-react";
import {
  type ChangeEvent,
  type ComponentProps,
  type DragEvent,
  type ReactNode,
  useRef,
  useState,
} from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useClient } from "@/hooks/use-sync";
import { addFiles } from "@/lib/files";
import { hasFinger } from "@/lib/finger";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Adds files, and remembers what went wrong. `targetId` is what they belong to. */
export function useAddFiles(targetId?: string) {
  const client = useClient();
  const [problem, setProblem] = useState("");
  return {
    problem,
    add: async (files: Iterable<File>, to = targetId) =>
      setProblem(await addFiles(client, files, to)),
  };
}

type Adding = ReturnType<typeof useAddFiles>;
type OnFiles = (files: File[]) => void;

/** Whether files are held over something, and what it needs to take them. */
function useDrop(onFiles: OnFiles) {
  const [isOver, setIsOver] = useState(false);
  const isFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
  return {
    isOver,
    handlers: {
      onDragOver: (event: DragEvent) => {
        if (!isFiles(event)) return;
        event.preventDefault();
        setIsOver(true);
      },
      onDragLeave: () => setIsOver(false),
      onDrop: (event: DragEvent) => {
        if (!isFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        setIsOver(false);
        onFiles([...event.dataTransfer.files]);
      },
    },
  };
}

interface Choice {
  isSingle?: boolean;
  /** Which files are offered, as in the `accept` of an input. */
  accept?: string;
}

/** A hidden input, and what opens it. */
export function useChoice(onFiles: OnFiles, { isSingle, accept }: Choice = {}) {
  const input = useRef<HTMLInputElement>(null);
  function choose(event: ChangeEvent<HTMLInputElement>) {
    // Copied, because clearing the field empties its list. Clearing allows the same file again.
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    onFiles(files);
  }
  return {
    open: () => input.current?.click(),
    element: (
      <input
        ref={input}
        type="file"
        multiple={!isSingle}
        accept={accept}
        hidden
        aria-label={t("Files to add")}
        onChange={choose}
      />
    ),
  };
}

/** Only an icon, for one file, unless it `isNamed`. `label` says what becomes of it. */
export function ChooseFileButton({
  onFile,
  label,
  accept,
  isNamed,
}: {
  onFile: (file: File) => void;
  label: string;
  accept: string;
  isNamed?: boolean;
}) {
  const choice = useChoice(([file]) => file && onFile(file), { isSingle: true, accept });
  if (isNamed) {
    return (
      <>
        <Button variant="outline" onClick={choice.open}>
          <UploadIcon data-icon="inline-start" />
          {label}
        </Button>
        {choice.element}
      </>
    );
  }
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        title={label}
        aria-label={label}
        className="text-muted-foreground"
        onClick={choice.open}
      >
        <UploadIcon />
      </Button>
      {choice.element}
    </>
  );
}

export function AddFilesButton({
  add,
  variant = "default",
}: Pick<Adding, "add"> & { variant?: "default" | "outline" }) {
  const choice = useChoice((files) => void add(files));
  return (
    <>
      <Button variant={variant} size="sm" aria-label={t("Add files")} onClick={choice.open}>
        <UploadIcon data-icon="inline-start" />
        <span className="max-sm:hidden">{t("Add files")}</span>
        <span className="sm:hidden">{t("Add")}</span>
      </Button>
      {choice.element}
    </>
  );
}

interface DropZoneProps extends Choice, Pick<ComponentProps<"button">, "className"> {
  onFiles: OnFiles;
  label?: string;
  /** What it can read, if not everything. */
  types?: string;
}

/** A place that shows that files can be dropped on it, or chosen with a click. */
export function DropZone({ onFiles, label, types, className, ...choosing }: DropZoneProps) {
  const { isOver, handlers } = useDrop(onFiles);
  const choice = useChoice(onFiles, choosing);
  return (
    <>
      <button
        type="button"
        onClick={choice.open}
        className={cn(
          "flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-muted-foreground/40 border-dashed px-4 py-6 text-center text-muted-foreground text-sm outline-none transition-colors hover:border-ring hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
          isOver && "border-ring bg-muted text-foreground",
          className,
        )}
        {...handlers}
      >
        <UploadIcon aria-hidden="true" className="mb-1 size-5" />
        <span className="font-medium text-foreground">
          {isOver
            ? t("Let go to add them")
            : hasFinger
              ? t("Choose files")
              : (label ?? t("Drop files here"))}
        </span>
        {hasFinger ? (
          types && <span className="text-xs">{types}</span>
        ) : (
          <span className="text-xs">
            {types ? t("or click to choose it: {types}", { types }) : t("or click to choose them")}
          </span>
        )}
      </button>
      {choice.element}
    </>
  );
}

interface FileDropProps extends Adding {
  label: string;
  className?: string;
  children?: ReactNode;
}

/** A whole area that takes files, wherever they are dropped in it. */
export function FileDrop({ add, problem, label, className, children }: FileDropProps) {
  const { isOver, handlers } = useDrop((files) => void add(files));
  return (
    <section
      aria-label={label}
      className={cn(
        "flex flex-col gap-4 rounded-2xl",
        isOver && "outline-2 outline-ring outline-dashed outline-offset-4",
        className,
      )}
      {...handlers}
    >
      {problem && (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>{problem}</AlertTitle>
        </Alert>
      )}
      {children}
    </section>
  );
}
