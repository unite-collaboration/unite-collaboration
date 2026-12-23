import { createFileBlockConfig, fileParse } from "@blocknote/core";
import { createReactBlockSpec, FileBlockWrapper, LinkWithCaption } from "@blocknote/react";
import type { LocalEntity } from "@unite/sync";
import { FileIcon, FileXIcon } from "lucide-react";
import { useEntity } from "@/hooks/use-sync";
import { describeSize, describeState, fileIdOf } from "@/lib/files";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { Thumbnail } from "./thumbnail";

/**
 * A file in a text, the same as in the list of files. What is stored is what the editor stores itself, so
 * that the server can read it.
 */
export const fileBlock = createReactBlockSpec(createFileBlockConfig, {
  meta: { fileBlockAccept: ["*/*"] },
  render: (props) => {
    const { url, name, caption } = props.block.props;
    // Before there is a file, and while it is being added.
    if (!url) return <FileBlockWrapper {...props} />;
    return (
      <div contentEditable={false} className="flex w-full flex-col gap-1 py-0.5">
        <FileRow url={url} name={name} />
        {caption && <span className="px-1 text-muted-foreground text-xs">{caption}</span>}
      </div>
    );
  },
  parse: fileParse(),
  toExternalHTML: ({ block: { props } }) =>
    props.url ? (
      <LinkWithCaption caption={props.caption}>
        <a href={props.url}>{props.name || props.url}</a>
      </LinkWithCaption>
    ) : null,
});

function FileRow({ url, name }: { url: string; name: string }) {
  const id = fileIdOf(url);
  const file = useEntity(id ?? null, "file") as LocalEntity<"file"> | undefined;
  if (!file) {
    const isGone = Boolean(id);
    const Icon = isGone ? FileXIcon : FileIcon;
    return (
      <span className={rowStyle}>
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{name || url}</span>
          {isGone && (
            <span className="text-muted-foreground text-xs">{t("This file was deleted")}</span>
          )}
        </span>
      </span>
    );
  }
  return (
    <a
      href={hrefOf(file)}
      data-record={file.id}
      draggable={false}
      className={`${rowStyle} text-foreground! no-underline! transition-colors hover:bg-muted/50`}
    >
      <Thumbnail file={file} className="size-10" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{file.data.name}</span>
        <span className="text-muted-foreground text-xs">
          {describeState(file) ?? describeSize(file.data.size)}
        </span>
      </span>
    </a>
  );
}

const rowStyle =
  "flex w-full max-w-md items-center gap-3 rounded-2xl border bg-card p-2 pr-4 text-left text-sm";
