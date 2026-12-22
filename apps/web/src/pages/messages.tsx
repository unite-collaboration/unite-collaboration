import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { LogOutIcon, MessagesSquareIcon, MoreHorizontalIcon, PlusIcon } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { cn } from "@/lib/utils";
import { MentionInput } from "../components/mention-input";
import { Nothing } from "../components/nothing";
import { Page } from "../components/page";
import { WithMentions } from "../components/with-mentions";
import { Person } from "../presence";
import { rememberedActor } from "../session";
import { type Conversation, useConversationActions, useConversations } from "../use-conversations";
import { useActors } from "../use-sync";

/** Conversations on the left, the open one on the right. On a phone, one after the other. */
export function MessagesPage({ id }: { id?: string | undefined }) {
  const conversations = useConversations();
  const open = conversations.find((conversation) => conversation.id === id);
  if (!conversations.length) {
    return (
      <Page title="Messages" actions={<NewConversation />}>
        <Nothing icon={MessagesSquareIcon} title="No messages yet" action={<NewConversation />}>
          Write to somebody directly, or start a conversation with several people. Only those who
          take part can read it.
        </Nothing>
      </Page>
    );
  }
  return (
    <Page
      title={open?.title ?? "Messages"}
      {...(open && { parents: [{ title: "Messages", href: "#/messages" }] })}
      layout="screen"
      actions={
        <>
          {open && <ConversationMenu conversation={open} />}
          <div className={cn(open && "hidden md:block")}>
            <NewConversation />
          </div>
        </>
      }
    >
      <div className="flex min-h-0 flex-1 gap-4">
        <nav
          aria-label="Conversations"
          className={cn("w-full overflow-y-auto md:block md:w-72 md:shrink-0", open && "hidden")}
        >
          <ul className="flex flex-col gap-1">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <ConversationItem conversation={conversation} isOpen={conversation.id === id} />
              </li>
            ))}
          </ul>
        </nav>
        {open ? (
          <Thread key={open.id} conversation={open} />
        ) : (
          <div className="hidden flex-1 rounded-2xl bg-muted/50 md:flex">
            <Nothing icon={MessagesSquareIcon} title="Choose a conversation" />
          </div>
        )}
      </div>
    </Page>
  );
}

function ConversationItem({
  conversation: { id, title, people, latest, unread },
  isOpen,
}: {
  conversation: Conversation;
  isOpen: boolean;
}) {
  const me = rememberedActor()?.id;
  const other = people.find((person) => person.id !== me) ?? people[0];
  return (
    <Item
      size="xs"
      className={cn(isOpen && "bg-muted")}
      render={<a href={`#/messages/${id}`} aria-current={isOpen ? "page" : undefined} />}
    >
      {other && (
        <ItemMedia>
          <Person actor={other} size="default" />
        </ItemMedia>
      )}
      <ItemContent className="min-w-0">
        <ItemTitle className={cn(unread === 0 && "font-normal")}>{title}</ItemTitle>
        <ItemDescription className="line-clamp-1">{latest?.data.body}</ItemDescription>
      </ItemContent>
      {unread > 0 && (
        <ItemActions>
          <Badge>
            {unread}
            <span className="sr-only"> new</span>
          </Badge>
        </ItemActions>
      )}
    </Item>
  );
}

function Thread({ conversation }: { conversation: Conversation }) {
  const { id, title, messages, unread } = conversation;
  const { send, read } = useConversationActions();
  const latest = messages.at(-1)?.id;
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && read(conversation);
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [latest, unread]);

  return (
    <section aria-label={title} className="flex min-w-0 flex-1 flex-col gap-4">
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <MessageScroller className="flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent className="mx-auto w-full max-w-3xl justify-end gap-3 py-2">
              {messages.map((message, index) => (
                <MessageScrollerItem key={message.id} messageId={message.id}>
                  <OneMessage message={message} before={messages[index - 1]} />
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      <div className="mx-auto w-full max-w-3xl">
        <MentionInput
          label="Message"
          placeholder={`Message ${title}`}
          onSend={(text) => send(id, text)}
        />
      </div>
    </section>
  );
}

/** Messages of the same person within this time belong together. */
const PAUSE_MS = 5 * 60_000;

function OneMessage({
  message,
  before,
}: {
  message: LocalEntity<"message">;
  before: LocalEntity<"message"> | undefined;
}) {
  const actors = useActors();
  const { createdBy, createdAt, data } = message;
  const author = actors.find(({ id }) => id === createdBy);
  const isOwn = createdBy === rememberedActor()?.id;
  const goesOn =
    before?.createdBy === createdBy &&
    Date.parse(createdAt) - Date.parse(before.createdAt) < PAUSE_MS;
  return (
    <Message align={isOwn ? "end" : "start"}>
      {!isOwn && (
        <MessageAvatar className={cn("bg-transparent", goesOn && "invisible")}>
          {author && <Person actor={author} size="default" />}
        </MessageAvatar>
      )}
      <MessageContent className="gap-1">
        {!goesOn && (
          <MessageHeader className="gap-2">
            {!isOwn && author && <span>{displayName(author, actors)}</span>}
            <time dateTime={createdAt} className="font-normal">
              {new Date(createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
            </time>
          </MessageHeader>
        )}
        <Bubble variant={isOwn ? "default" : "muted"}>
          <BubbleContent className="whitespace-pre-wrap">
            <WithMentions text={data.body} known={data.mentions} />
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function ConversationMenu({ conversation }: { conversation: Conversation }) {
  const { leave } = useConversationActions();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label="More actions" />}
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              location.hash = "#/messages";
              leave(conversation);
            }}
          >
            <LogOutIcon />
            Leave conversation
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NewConversation() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        New conversation
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New conversation</DialogTitle>
            <DialogDescription>Only those who take part can read it.</DialogDescription>
          </DialogHeader>
          <ConversationForm onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ConversationForm({ onDone }: { onDone: () => void }) {
  const { start } = useConversationActions();
  const actors = useActors();
  const me = rememberedActor()?.id;
  const [chosen, setChosen] = useState<string[]>([]);
  const others = actors.filter(
    ({ id, kind, disabled }) => id !== me && kind === "human" && !disabled,
  );

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    const id = await start(chosen, name);
    onDone();
    location.hash = `#/messages/${id}`;
  }

  return (
    <form onSubmit={create} className="contents">
      <FieldGroup>
        <FieldSet>
          <FieldLegend variant="label">With</FieldLegend>
          {others.length === 0 && (
            <p className="text-muted-foreground text-sm">
              You are alone here so far.{" "}
              <a href="#/settings/people" className="underline underline-offset-4">
                Invite people
              </a>
            </p>
          )}
          <FieldGroup data-slot="checkbox-group" className="max-h-64 gap-3 overflow-y-auto">
            {others.map((actor) => (
              <Field key={actor.id} orientation="horizontal">
                <Checkbox
                  id={`with-${actor.id}`}
                  checked={chosen.includes(actor.id)}
                  onCheckedChange={(checked) =>
                    setChosen((current) =>
                      checked ? [...current, actor.id] : current.filter((id) => id !== actor.id),
                    )
                  }
                />
                <FieldLabel htmlFor={`with-${actor.id}`} className="font-normal">
                  <Person actor={actor} />
                  {displayName(actor, actors)}
                </FieldLabel>
              </Field>
            ))}
          </FieldGroup>
        </FieldSet>
        {chosen.length > 1 && (
          <Field>
            <FieldLabel htmlFor="conversation-name">Name</FieldLabel>
            <Input
              id="conversation-name"
              name="name"
              maxLength={500}
              placeholder="What it is about (optional)"
              autoComplete="off"
            />
          </Field>
        )}
      </FieldGroup>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" disabled={chosen.length === 0}>
          Start
        </Button>
      </DialogFooter>
    </form>
  );
}
