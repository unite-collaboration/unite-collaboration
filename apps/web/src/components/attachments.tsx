import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { useList } from "@/hooks/use-sync";
import { describeSize, describeState } from "@/lib/files";
import { hrefOf } from "@/lib/links";
import { AddFilesButton, FileDrop, useAddFiles } from "./file-drop";
import { Thumbnail } from "./thumbnail";

export const useAttachments = (targetId: string) =>
  useList("file")
    .filter(({ data }) => data.targetId === targetId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

/** The files of a record. */
export function Attachments({ targetId }: { targetId: string }) {
  const files = useAttachments(targetId);
  const adding = useAddFiles(targetId);
  return (
    <FileDrop label="Files" className="min-h-40" {...adding}>
      {files.length === 0 && (
        <p className="text-muted-foreground">Drop files here, or choose them.</p>
      )}
      <ul className="flex flex-col gap-2 empty:hidden">
        {files.map((file) => (
          <li key={file.id}>
            <Item size="xs" variant="outline" render={<a href={hrefOf(file)} />}>
              <ItemMedia>
                <Thumbnail file={file} className="size-10" />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle>{file.data.name}</ItemTitle>
                <ItemDescription>
                  {describeState(file) ?? describeSize(file.data.size)}
                </ItemDescription>
              </ItemContent>
            </Item>
          </li>
        ))}
      </ul>
      <div>
        <AddFilesButton variant="outline" add={adding.add} />
      </div>
    </FileDrop>
  );
}
