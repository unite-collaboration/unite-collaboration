import { createReactInlineContentSpec } from "@blocknote/react";
import { displayName, type EntityDataByType, MEMBER, mentionConfig } from "@unite/contracts";
import { AtSignIcon, FileXIcon } from "lucide-react";
import { useActors, useEntity } from "@/hooks/use-sync";
import { nameOfOption } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { navigate } from "@/lib/route";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";
import { RecordIcon, RecordTitle } from "./record-badge";

/** As high as a line. What it has more than its letters need is taken from around it, so that no line gets higher. */
const style =
  "mention -my-px inline-flex max-w-full items-center gap-1 rounded-full border bg-input/30 px-2.5 py-px align-baseline font-medium text-[0.8125rem] text-foreground! leading-5 no-underline!";

/**
 * Somebody or something named in a text. It always says what they are called now, wherever it was written.
 * What is stored besides the id is only for when they are gone.
 */
export function Mention({ entity: type, id, title, isFilled }: MentionProps) {
  const className = cn(isFilled && filled);
  return type === MEMBER ? (
    <MentionedPerson id={id} name={title} className={className} />
  ) : (
    <MentionedRecord id={id} title={title} className={className} />
  );
}

interface MentionProps extends Record<"entity" | "id" | "title", string> {
  /** On a filled background, such as a message of one's own. */
  isFilled?: boolean | undefined;
}

/** All of it in the colour of the text around it, which is the only one that can be read there. */
const filled =
  "border-current/30 bg-current/10 text-current! hover:bg-current/20 [&_*]:text-current!";

function MentionedPerson({ id, name, className }: Record<"id" | "name" | "className", string>) {
  const actors = useActors();
  const actor = actors.find((each) => each.id === id);
  const isOwn = id === rememberedActor()?.id;
  return (
    <span
      contentEditable={false}
      className={cn(style, isOwn && "border-marker bg-marker/20", className)}
    >
      <AtSignIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      <span className="truncate">{actor ? displayName(actor, actors, language) : name}</span>
    </span>
  );
}

function MentionedRecord({ id, title, className }: Record<"id" | "title" | "className", string>) {
  const record = useEntity(id);
  if (!record) {
    return (
      <span
        contentEditable={false}
        title={t("It was deleted, or it has not arrived on this device yet.")}
        className={cn(style, "text-muted-foreground!", className)}
      >
        <FileXIcon aria-hidden="true" className="size-3 shrink-0" />
        <span className="truncate">{title || t("Untitled")}</span>
      </span>
    );
  }
  return (
    <a
      contentEditable={false}
      href={hrefOf(record)}
      data-record={id}
      draggable={false}
      className={cn(style, "cursor-pointer hover:bg-muted", className)}
      onClick={(event) => {
        // Within a text, browsers put the cursor there instead of following a link.
        event.preventDefault();
        navigate(hrefOf(record));
      }}
    >
      <RecordIcon entity={record} className="size-3" />
      <span className="truncate">
        <RecordTitle entity={record} />
      </span>
      {record.type === "task" && (
        <span className="shrink-0 font-normal text-muted-foreground text-xs">
          {nameOfOption((record.data as EntityDataByType["task"]).status)}
        </span>
      )}
    </a>
  );
}

export const mentionContent = createReactInlineContentSpec(mentionConfig, {
  render: ({ inlineContent: { props } }) => <Mention {...props} />,
  toExternalHTML: ({ inlineContent: { props } }) => <span>{props.title}</span>,
});
