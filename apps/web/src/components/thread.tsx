import { displayName, inWords } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  MessageCircleIcon,
  MoreHorizontalIcon,
  PaperclipIcon,
  PencilIcon,
  PlusIcon,
  ReplyIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroupButton } from "@/components/ui/input-group";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@/components/ui/message-scroller";
import { toast } from "@/components/ui/toast";
import { type Conversation, useConversationActions } from "@/hooks/use-conversations";
import { useRemove } from "@/hooks/use-remove";
import { useActors, useList, useViewing } from "@/hooks/use-sync";
import { dayOf, useToday } from "@/hooks/use-today";
import { describeDay, timeOf } from "@/lib/fields";
import { describeSize, describeState } from "@/lib/files";
import { language, t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";
import { CallOf } from "./call-status";
import { MentionInput } from "./mention-input";
import { Nothing } from "./nothing";
import { Person } from "./presence";
import { Thumbnail } from "./thumbnail";
import { WithMentions } from "./with-mentions";

type OneMessage = LocalEntity<"message">;
type OneFile = LocalEntity<"file">;

/** What the text below is for, if it is not simply the next message. */
interface Intent {
  kind: "reply" | "edit";
  message: OneMessage;
}

interface ThreadProps {
  conversation: Conversation;
  /** Begins the conversation with the first message, if there is none yet. Returns its id. */
  start?: () => Promise<string>;
}

/** What was said, and the place to say something. */
export function Thread({ conversation, start }: ThreadProps) {
  const { title, messages, unread } = conversation;
  useViewing(conversation);
  const { read } = useConversationActions();
  const [intent, setIntent] = useState<Intent>();
  const [files, setFiles] = useState<File[]>([]);
  const [isOver, setIsOver] = useState(false);
  const all = useList("file");
  const attached = useMemo(() => {
    const known = new Map(messages.map(({ id }) => [id, [] as OneFile[]]));
    for (const file of all) known.get(file.data.targetId ?? "")?.push(file);
    return known;
  }, [all, messages]);

  const latest = messages.at(-1)?.id;
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && read(conversation);
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [latest, unread]);

  return (
    <section
      aria-label={title}
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-4 rounded-2xl",
        isOver && "outline-2 outline-ring outline-dashed",
      )}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setIsOver(false);
        const dropped = [...event.dataTransfer.files];
        setFiles((current) => [...current, ...dropped]);
      }}
    >
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <MessageScroller className="flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent className="mx-auto w-full max-w-3xl justify-end gap-3 py-2">
              {messages.map((message, index) => (
                <MessageScrollerItem key={message.id} messageId={message.id}>
                  <NewDay at={message.createdAt} before={messages[index - 1]?.createdAt} />
                  <MessageRow
                    message={message}
                    before={messages[index - 1]}
                    answered={messages.find(({ id }) => id === message.data.replyToId)}
                    files={attached.get(message.id) ?? []}
                    onIntent={setIntent}
                  />
                </MessageScrollerItem>
              ))}
              {messages.length === 0 && (
                <Nothing icon={MessageCircleIcon} title={t("Write the first message")}>
                  {t("Only {title} and you can read it.", { title })}
                </Nothing>
              )}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      <Composer
        conversation={conversation}
        start={start}
        intent={intent}
        files={files}
        onFiles={setFiles}
        onDone={() => setIntent(undefined)}
      />
    </section>
  );
}

interface ComposerProps {
  conversation: Conversation;
  start: ThreadProps["start"];
  intent: Intent | undefined;
  files: File[];
  onFiles: (files: File[]) => void;
  /** The next text is a message of its own again. */
  onDone: () => void;
}

function Composer(props: ComposerProps) {
  const { conversation, start, intent, files, onFiles, onDone } = props;
  const { title } = conversation;
  const { send, edit } = useConversationActions();
  const input = useRef<HTMLTextAreaElement>(null);
  const choice = useRef<HTMLInputElement>(null);
  const isEditing = intent?.kind === "edit";

  useEffect(() => {
    if (!intent) return;
    input.current?.focus();
    input.current?.setSelectionRange(-1, -1);
  }, [intent]);

  async function submit(text: string) {
    onDone();
    if (isEditing) return edit(intent.message.id, text);
    onFiles([]);
    const id = start ? await start() : conversation.id;
    const problem = await send(id, text, { files, replyToId: intent?.message.id ?? null });
    if (problem) toast.add({ type: "error", title: problem });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
      {intent && (
        <div className="flex items-center gap-2 text-sm">
          <Quote>
            <span className="font-medium text-foreground">
              {isEditing ? t("Change your message") : t("Reply to")}
            </span>{" "}
            {inWords(intent.message.data.body) || t("a file")}
          </Quote>
          <Button variant="ghost" size="icon-xs" aria-label={t("Cancel")} onClick={onDone}>
            <XIcon />
          </Button>
        </div>
      )}
      {!isEditing && (
        <ul aria-label={t("Files to send")} className="flex flex-wrap gap-2 empty:hidden">
          {files.map((file, index) => (
            <li key={`${index}:${file.name}`} className="max-w-full">
              <Badge variant="secondary" className="h-7 max-w-full pr-0.5">
                <PaperclipIcon />
                <span className="truncate">{file.name}</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t("Remove {name}", { name: file.name })}
                  onClick={() => onFiles(files.toSpliced(index, 1))}
                >
                  <XIcon />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <MentionInput
        key={isEditing ? intent.message.id : "new"}
        ref={input}
        label={t("Message")}
        placeholder={t("Message to {title}", { title })}
        defaultValue={isEditing ? intent.message.data.body : ""}
        hasRecords
        canBeEmpty={files.length > 0 && !isEditing}
        before={
          !isEditing && (
            <InputGroupButton
              size="icon-xs"
              aria-label={t("Add files")}
              onClick={() => choice.current?.click()}
            >
              <PlusIcon />
            </InputGroupButton>
          )
        }
        onSend={(text) => void submit(text)}
        onPaste={(event) => {
          const pasted = [...event.clipboardData.files];
          if (!pasted.length || isEditing) return;
          event.preventDefault();
          onFiles([...files, ...pasted]);
        }}
        onEscape={onDone}
      />
      <input
        ref={choice}
        type="file"
        multiple
        hidden
        aria-label={t("Files to add")}
        onChange={(event) => {
          // Copied, because clearing the field empties its list.
          const chosen = [...(event.target.files ?? [])];
          event.target.value = "";
          onFiles([...files, ...chosen]);
          input.current?.focus();
        }}
      />
    </div>
  );
}

const Quote = ({ children }: { children: ReactNode }) => (
  <span className="line-clamp-1 min-w-0 flex-1 border-l-2 pl-2 text-left text-muted-foreground">
    {children}
  </span>
);

/** Said once, above the first message of each day. */
function NewDay({ at, before }: { at: string; before: string | undefined }) {
  const today = useToday();
  const day = dayOf(at);
  if (before && dayOf(before) === day) return null;
  return (
    <p className="flex items-center gap-3 pt-3 pb-4 text-muted-foreground text-xs before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
      {describeDay(day, today)}
    </p>
  );
}

/** Messages of the same person within this time belong together. */
const PAUSE_MS = 5 * 60_000;

interface MessageRowProps {
  message: OneMessage;
  before: OneMessage | undefined;
  /** What this one is an answer to. */
  answered: OneMessage | undefined;
  files: OneFile[];
  onIntent: (intent: Intent) => void;
}

function MessageRow({ message, before, answered, files, onIntent }: MessageRowProps) {
  const actors = useActors();
  const { scrollToMessage } = useMessageScroller();
  const { createdBy, createdAt, updatedAt, data } = message;
  const author = actors.find(({ id }) => id === createdBy);
  const isOwn = createdBy === rememberedActor()?.id;
  const goesOn =
    before?.createdBy === createdBy &&
    dayOf(before.createdAt) === dayOf(createdAt) &&
    Date.parse(createdAt) - Date.parse(before.createdAt) < PAUSE_MS;
  return (
    <Message align={isOwn ? "end" : "start"} data-record={message.id}>
      {!isOwn && (
        <MessageAvatar className={cn("bg-transparent", goesOn && "invisible")}>
          {author && <Person actor={author} size="default" />}
        </MessageAvatar>
      )}
      <MessageContent className="gap-1">
        {!goesOn && (
          <MessageHeader className="gap-2">
            {!isOwn && author && <span>{displayName(author, actors, language)}</span>}
            <time dateTime={createdAt} className="font-normal">
              {timeOf(createdAt)}
            </time>
          </MessageHeader>
        )}
        {answered && (
          <button
            type="button"
            data-slot="message-answered"
            title={t("Show this message")}
            className="flex max-w-[80%] cursor-pointer px-3.5 text-xs"
            onClick={() => scrollToMessage(answered.id, { align: "center", behavior: "smooth" })}
          >
            <Quote>{inWords(answered.data.body) || t("A file")}</Quote>
          </button>
        )}
        {files.map((file) => (
          <AttachedFile key={file.id} file={file} />
        ))}
        <div className="flex w-full items-center gap-1 group-data-[align=end]/message:flex-row-reverse">
          {data.body && (
            <Bubble variant={isOwn ? "default" : "muted"}>
              <BubbleContent className="whitespace-pre-wrap">
                <WithMentions text={data.body} known={data.mentions} isFilled={isOwn} />
              </BubbleContent>
            </Bubble>
          )}
          <MessageActions message={message} isOwn={isOwn} onIntent={onIntent} />
          {wasEdited(createdAt, updatedAt) && (
            <span className="text-muted-foreground text-xs">{t("Edited")}</span>
          )}
        </div>
        <div className="empty:hidden group-data-[align=end]/message:self-end">
          <CallOf entity={message} />
        </div>
      </MessageContent>
    </Message>
  );
}

/** The server may write down a new message a moment after it was made. */
const wasEdited = (createdAt: string, updatedAt: string) =>
  Date.parse(updatedAt) - Date.parse(createdAt) > 1_000;

function AttachedFile({ file }: { file: OneFile }) {
  const { mimeType, name, size } = file.data;
  if (mimeType.startsWith("image/")) {
    return (
      <a
        data-slot="message-file"
        href={hrefOf(file)}
        className="rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Thumbnail file={file} className="h-44 w-60 max-w-full rounded-2xl" />
        <span className="sr-only">{name}</span>
      </a>
    );
  }
  return (
    <Item
      data-slot="message-file"
      variant="outline"
      size="xs"
      className="w-fit max-w-[80%]"
      render={<a href={hrefOf(file)} />}
    >
      <ItemMedia>
        <Thumbnail file={file} className="size-10" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="wrap-anywhere">{name}</ItemTitle>
        <ItemDescription>{describeState(file) ?? describeSize(size)}</ItemDescription>
      </ItemContent>
    </Item>
  );
}

interface MessageActionsProps {
  message: OneMessage;
  isOwn: boolean;
  onIntent: (intent: Intent) => void;
}

/** Appears when somebody points at the message. On a touch screen, it is always there. */
function MessageActions({ message, isOwn, onIntent }: MessageActionsProps) {
  const remove = useRemove();
  return (
    <div className="flex shrink-0 text-muted-foreground transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100 has-aria-expanded:opacity-100 pointer-fine:opacity-0">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("Reply")}
        onClick={() => onIntent({ kind: "reply", message })}
      >
        <ReplyIcon />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-xs" aria-label={t("More actions")} />}
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align={isOwn ? "end" : "start"}>
          <DropdownMenuGroup>
            {isOwn && message.data.body && (
              <DropdownMenuItem onClick={() => onIntent({ kind: "edit", message })}>
                <PencilIcon />
                {t("Edit")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => void remove(message, t("Message deleted"))}
            >
              <Trash2Icon />
              {t("Delete")}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
