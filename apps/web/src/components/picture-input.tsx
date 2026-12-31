import type { LocalEntity } from "@unite/sync";
import { ImageIcon, UploadIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useClient, useEntity, useList } from "@/hooks/use-sync";
import { addFiles } from "@/lib/files";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useChoice } from "./file-drop";
import { Thumbnail } from "./thumbnail";

type FileEntity = LocalEntity<"file">;
const isPicture = ({ data }: FileEntity) => data.mimeType.startsWith("image/");
/** What was added last is mostly what somebody wants. */
const LIMIT = 24;

interface PictureInputProps {
  id: string | undefined;
  /** The id of a file, or empty. */
  value: string;
  label: string;
  /** What a new one belongs to. */
  targetId?: string;
  /** Pictures of this record come first. */
  near?: string | null;
  onChange: (value: string) => void;
}

/** A picture out of the files, or a new one from the device. */
export function PictureInput(props: PictureInputProps) {
  const { id, value, label, targetId, near, onChange } = props;
  const client = useClient();
  const [isOpen, setIsOpen] = useState(false);
  const [problem, setProblem] = useState("");
  const chosen = useEntity(value, "file");
  const choose = (next: string) => {
    onChange(next);
    setIsOpen(false);
  };
  const add = async (files: File[]) =>
    setProblem(await addFiles(client, files, targetId, (_, added) => choose(added)));
  const choice = useChoice((files) => void add(files), { isSingle: true, accept: "image/*" });
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-center gap-2">
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger
            render={
              <Button
                id={id}
                variant="outline"
                className="h-auto min-h-9 min-w-0 flex-1 justify-start gap-2 p-1.5 font-normal"
                aria-label={t("Choose a picture: {name}", { name: label })}
              />
            }
          >
            {chosen ? (
              <Thumbnail file={chosen} className="h-10 w-14" />
            ) : (
              <ImageIcon aria-hidden="true" className="mx-1.5 text-muted-foreground" />
            )}
            <span className={chosen ? "min-w-0 truncate" : "text-muted-foreground"}>
              {chosen ? titleOf(chosen) : t("Choose a picture")}
            </span>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3"
          >
            <Button variant="outline" size="sm" onClick={choice.open}>
              <UploadIcon data-icon="inline-start" />
              {t("From this device")}
            </Button>
            {isOpen && <Pictures near={[near, targetId]} chosen={value} onChoose={choose} />}
          </PopoverContent>
        </Popover>
        {value && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-muted-foreground"
            aria-label={t("Remove {name}", { name: label })}
            onClick={() => choose("")}
          >
            <XIcon />
          </Button>
        )}
      </div>
      {problem && <FieldError>{problem}</FieldError>}
      {choice.element}
    </div>
  );
}

interface PicturesProps {
  near: (string | null | undefined)[];
  chosen: string;
  onChoose: (id: string) => void;
}

function Pictures({ near, chosen, onChoose }: PicturesProps) {
  const rank = ({ data }: FileEntity) => (data.targetId && near.includes(data.targetId) ? 0 : 1);
  const files = useList("file")
    .filter(isPicture)
    .toSorted((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, LIMIT);
  if (!files.length) return null;
  return (
    <ul
      aria-label={t("Pictures")}
      className="-m-1 grid max-h-64 grid-cols-4 gap-2 overflow-y-auto p-1"
    >
      {files.map((file) => (
        <li key={file.id}>
          <button
            type="button"
            aria-label={titleOf(file)}
            aria-pressed={file.id === chosen}
            title={titleOf(file)}
            onClick={() => onChoose(file.id)}
            className="block w-full rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-primary"
          >
            <Thumbnail file={file} className="aspect-square w-full" />
          </button>
        </li>
      ))}
    </ul>
  );
}
