import { TriangleAlertIcon, UploadIcon } from "lucide-react";
import { type ChangeEvent, type ReactNode, useRef, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useClient } from "@/hooks/use-sync";
import { addFiles } from "@/lib/files";
import { cn } from "@/lib/utils";

/** Adds files, and remembers what went wrong. `targetId` is what they belong to. */
export function useAddFiles(targetId?: string) {
  const client = useClient();
  const [problem, setProblem] = useState("");
  return {
    problem,
    add: async (files: Iterable<File>) => setProblem(await addFiles(client, files, targetId)),
  };
}

type Adding = ReturnType<typeof useAddFiles>;

export function AddFilesButton({
  add,
  variant = "default",
}: Pick<Adding, "add"> & { variant?: "default" | "outline" }) {
  const input = useRef<HTMLInputElement>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    // Copied, because clearing the field empties its list. Clearing allows the same file again.
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    void add(files);
  }

  return (
    <>
      <Button variant={variant} size="sm" onClick={() => input.current?.click()}>
        <UploadIcon data-icon="inline-start" />
        Add files
      </Button>
      <input ref={input} type="file" multiple hidden aria-label="Files to add" onChange={choose} />
    </>
  );
}

interface FileDropProps extends Adding {
  label: string;
  className?: string;
  children?: ReactNode;
}

/** An area that takes files. */
export function FileDrop({ add, problem, label, className, children }: FileDropProps) {
  const [over, setOver] = useState(false);
  return (
    <section
      aria-label={label}
      className={cn(
        "flex flex-col gap-4 rounded-2xl",
        over && "outline-2 outline-ring outline-dashed outline-offset-4",
        className,
      )}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(false);
        void add([...event.dataTransfer.files]);
      }}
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
