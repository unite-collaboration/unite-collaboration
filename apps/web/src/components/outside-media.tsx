import {
  audioParse,
  createAudioBlockConfig,
  createImageBlockConfig,
  createVideoBlockConfig,
  imageParse,
  videoParse,
} from "@blocknote/core";
import {
  AudioBlock,
  AudioToExternalHTML,
  createReactBlockSpec,
  FileBlockWrapper,
  ImageBlock,
  ImageToExternalHTML,
  LinkWithCaption,
  VideoBlock,
  VideoToExternalHTML,
} from "@blocknote/react";
import { FilmIcon, ImageIcon, type LucideIcon, Volume2Icon } from "lucide-react";
import { type ComponentProps, type ComponentType, useState } from "react";
import { Button } from "@/components/ui/button";
import { outsideHostOf } from "@/lib/files";
import { t } from "@/lib/i18n";

/** What somebody asked for, for as long as the page is open. */
const asked = new Set<string>();

type BlockProps = ComponentProps<typeof ImageBlock>;

/**
 * Pictures, films and sounds from other addresses load only once somebody asks for them. Whoever owns the address learns
 * who looks at the text and when, and the address itself can carry away what an agent was talked into writing there.
 * The parts of the editor ask for an address before `resolveFileUrl` has answered, so they must not be there until then.
 */
function onceAsked(Block: ComponentType<BlockProps>, Icon: LucideIcon) {
  return function Media(props: BlockProps) {
    const { url } = props.block.props;
    const [, setCount] = useState(0);
    const host = outsideHostOf(url);
    if (host === undefined || asked.has(url)) return <Block {...props} />;
    return (
      <FileBlockWrapper {...(props as unknown as ComponentProps<typeof FileBlockWrapper>)}>
        <div
          contentEditable={false}
          className="flex w-full max-w-md items-center gap-3 rounded-2xl border bg-card p-2 pr-3 text-sm"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{props.block.props.name || host}</span>
            <span className="text-muted-foreground text-xs">
              {t("From {host}, which sees it if you load this", { host })}
            </span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`${t("Show")}: ${props.block.props.name || host}`}
            onClick={() => {
              asked.add(url);
              setCount((count) => count + 1);
            }}
          >
            {t("Show")}
          </Button>
        </div>
      </FileBlockWrapper>
    );
  };
}

/** Copied, it is a link: a picture would load as soon as it is put together. */
function linkIfOutside(Html: ComponentType<BlockProps>) {
  return function ExternalHtml(props: BlockProps) {
    const { url, name, caption } = props.block.props;
    if (outsideHostOf(url) === undefined || asked.has(url)) return <Html {...props} />;
    return (
      <LinkWithCaption caption={caption}>
        <a href={url}>{name || url}</a>
      </LinkWithCaption>
    );
  };
}

// Films and sounds have the same properties, or fewer.
const like = (Block: unknown) => Block as ComponentType<BlockProps>;

export const imageBlock = createReactBlockSpec(createImageBlockConfig, (config) => ({
  meta: { fileBlockAccept: ["image/*"] },
  render: onceAsked(like(ImageBlock), ImageIcon),
  parse: imageParse(config),
  toExternalHTML: linkIfOutside(like(ImageToExternalHTML)),
  runsBefore: ["file"],
}));

export const videoBlock = createReactBlockSpec(createVideoBlockConfig, (config) => ({
  meta: { fileBlockAccept: ["video/*"] },
  render: onceAsked(like(VideoBlock), FilmIcon) as never,
  parse: videoParse(config),
  toExternalHTML: linkIfOutside(like(VideoToExternalHTML)) as never,
  runsBefore: ["file"],
}));

export const audioBlock = createReactBlockSpec(createAudioBlockConfig, (config) => ({
  meta: { fileBlockAccept: ["audio/*"] },
  render: onceAsked(like(AudioBlock), Volume2Icon) as never,
  parse: audioParse(config),
  toExternalHTML: linkIfOutside(like(AudioToExternalHTML)) as never,
  runsBefore: ["file"],
}));
