import { UploadIcon } from "lucide-react";
import { type ChangeEvent, type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { addFiles } from "./files";
import { useSync } from "./use-sync";

interface FileDropProps {
  /** What the files belong to. */
  targetId?: string;
  label: string;
  className?: string;
  children?: ReactNode;
}

/** An area that takes files, and a button for choosing them. */
export function FileDrop({ targetId, label, className, children }: FileDropProps) {
  const client = useSync();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState("");

  const add = async (files: Iterable<File>) => setProblem(await addFiles(client, files, targetId));

  function choose(event: ChangeEvent<HTMLInputElement>) {
    // Copied, because clearing the field empties its list. Clearing allows the same file again.
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    void add(files);
  }

  return (
    <section
      aria-label={label}
      className={`rounded-2xl ${over ? "outline-2 outline-ring outline-dashed outline-offset-4" : ""} ${className ?? ""}`}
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
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium text-sm">{label}</h2>
        <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
          <UploadIcon data-icon="inline-start" /> Add files
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label={`Add files to ${label}`}
          onChange={choose}
        />
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-destructive text-sm">
          {problem}
        </p>
      )}
      {children}
    </section>
  );
}
