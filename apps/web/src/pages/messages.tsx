import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  LogOutIcon,
  MessagesSquareIcon,
  MoreHorizontalIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { FieldInput } from "@/components/field-input";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Person } from "@/components/presence";
import { Thread } from "@/components/thread";
import { Badge } from "@/components/ui/badge";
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
  DropdownMenuSeparator,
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
import {
  type Conversation,
  useConversationActions,
  useConversations,
} from "@/hooks/use-conversations";
import { useActors } from "@/hooks/use-sync";
import { dayOf, useToday } from "@/hooks/use-today";
import { describeDay, fieldOf, timeOf } from "@/lib/fields";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";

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
  const actors = useActors();
  const today = useToday();
  const others = people.filter((person) => person.id !== me);
  const faces = (others.length ? others : people).slice(0, 2);
  const author = latest && actors.find((actor) => actor.id === latest.createdBy);
  const by =
    author?.id === me
      ? "You: "
      : others.length > 1 && author
        ? `${author.name.split(" ")[0]}: `
        : "";
  const at = latest?.createdAt;
  return (
    <Item
      size="xs"
      className={cn(isOpen && "bg-muted")}
      render={<a href={`#/messages/${id}`} aria-current={isOpen ? "page" : undefined} />}
    >
      <ItemMedia className="relative size-8">
        {faces.map((face, index) => (
          <span
            key={face.id}
            // Two people overlap, from corner to corner.
            className={cn(
              "inline-flex",
              faces.length > 1 && "absolute rounded-full ring-2 ring-background",
              faces.length > 1 && (index ? "right-0 bottom-0" : "top-0 left-0"),
            )}
          >
            <Person actor={face} size={faces.length > 1 ? "sm" : "default"} />
          </span>
        ))}
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className={cn("w-full", unread === 0 && "font-normal")}>
          <span className="min-w-0 flex-1 truncate">{title}</span>
          {at && (
            <time dateTime={at} className="font-normal text-muted-foreground text-xs">
              {dayOf(at) === today ? timeOf(at) : describeDay(dayOf(at), today)}
            </time>
          )}
        </ItemTitle>
        <ItemDescription className="line-clamp-1">
          {latest && by + (latest.data.body || "Sent a file")}
        </ItemDescription>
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

function ConversationMenu({ conversation }: { conversation: Conversation }) {
  const { leave } = useConversationActions();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label="More actions" />}
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setIsOpen(true)}>
              <UsersIcon />
              Name and people
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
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
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Name and people</DialogTitle>
            <DialogDescription>
              Whoever you add can read everything that was said before.
            </DialogDescription>
          </DialogHeader>
          <ConversationPeople conversation={conversation} />
          <DialogFooter>
            <DialogClose render={<Button />}>Done</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ConversationPeople({ conversation }: { conversation: Conversation }) {
  const { id, entity, people } = conversation;
  const { invite } = useConversationActions();
  const actors = useActors();
  const name = fieldOf("conversation", "name");
  const others = useColleagues().filter((actor) => !people.some((each) => each.id === actor.id));
  return (
    <FieldGroup>
      {name && (
        <Field>
          <FieldLabel htmlFor="conversation-name">Name</FieldLabel>
          <FieldInput id="conversation-name" entity={entity as LocalEntity} field={name} />
        </Field>
      )}
      <ul aria-label="Taking part" className="flex max-h-64 flex-col gap-2 overflow-y-auto">
        {people.map((actor) => (
          <li key={actor.id} className="flex min-h-8 items-center gap-2 text-sm">
            <Person actor={actor} size="default" />
            {displayName(actor, actors)}
          </li>
        ))}
        {others.map((actor) => (
          <li key={actor.id} className="flex min-h-8 items-center gap-2 text-sm">
            <Person actor={actor} size="default" />
            <span className="flex-1 text-muted-foreground">{displayName(actor, actors)}</span>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Add ${displayName(actor, actors)}`}
              onClick={() => invite(id, actor.id)}
            >
              Add
            </Button>
          </li>
        ))}
      </ul>
    </FieldGroup>
  );
}

/** Everyone this person can write to. */
function useColleagues() {
  const me = rememberedActor()?.id;
  return useActors().filter(({ id, kind, disabled }) => id !== me && kind === "human" && !disabled);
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
  const [chosen, setChosen] = useState<string[]>([]);
  const others = useColleagues();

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
