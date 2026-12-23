import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  LogOutIcon,
  MessagesSquareIcon,
  MoreHorizontalIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { FieldInput } from "@/components/field-input";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Mark, NameFlag, Person } from "@/components/presence";
import { Thread } from "@/components/thread";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { type Conversation, useContacts, useConversationActions } from "@/hooks/use-conversations";
import { useActors } from "@/hooks/use-sync";
import { dayOf, useToday } from "@/hooks/use-today";
import { describeDay, fieldOf, timeOf } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";

/**
 * Everyone there is to write to on the left, and what was said on the right. `id` is a conversation, or a
 * person nothing was said to yet. On a phone, one comes after the other.
 */
export function MessagesPage({ id }: { id?: string | undefined }) {
  const { colleagues, groups } = useContacts();
  const { start } = useConversationActions();
  const colleague = colleagues.find(
    ({ actor, conversation }) => actor.id === id || (id && conversation.id === id),
  );
  const open = colleague?.conversation ?? groups.find((group) => group.id === id);

  async function begin() {
    const started = await start(colleague ? [colleague.actor.id] : [], "");
    location.replace(`#/messages/${started}`);
    return started;
  }

  const people = <People colleagues={colleagues} groups={groups} open={open} />;
  return (
    <Page
      title={open?.title ?? t("Messages")}
      {...(open && { parents: [{ title: t("Messages"), href: "#/messages" }] })}
      layout="screen"
      meetingPoint={open?.id}
      bar={people}
      actions={open?.entity && <ConversationMenu conversation={open} entity={open.entity} />}
    >
      {open ? (
        <Thread
          key={colleague?.actor.id ?? open.id}
          conversation={open}
          {...(!open.id && { start: begin })}
        />
      ) : (
        <>
          <div className="-mx-4 flex min-h-0 flex-1 flex-col md:hidden">{people}</div>
          <div className="hidden flex-1 md:flex">
            <Nothing icon={MessagesSquareIcon} title={t("Whom do you want to write to?")}>
              {t("Choose somebody on the left. Only those who take part can read it.")}
            </Nothing>
          </div>
        </>
      )}
    </Page>
  );
}

interface PeopleProps extends ReturnType<typeof useContacts> {
  open: Conversation | undefined;
}

function People({ colleagues, groups, open }: PeopleProps) {
  return (
    <nav aria-label={t("Conversations")} className="flex min-h-0 flex-1 flex-col">
      <div className="app-drag hidden h-16 shrink-0 items-center px-4 md:flex">
        <h2 className="font-medium text-sm">{t("Messages")}</h2>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 pb-4">
        <Group title={t("People")}>
          {colleagues.length === 0 && (
            <p className="px-3 text-muted-foreground text-sm">
              {t("You are alone here so far. Colleagues appear as soon as they have signed in.")}
            </p>
          )}
          {colleagues.map(({ actor, conversation, isHere }) => (
            <li key={actor.id}>
              <Entry
                conversation={conversation}
                href={`#/messages/${conversation.id || actor.id}`}
                isOpen={conversation === open}
                picture={<Person actor={actor} size="default" />}
                {...(isHere && { name: <NameFlag actor={actor} /> })}
              />
            </li>
          ))}
        </Group>
        <Group title={t("Groups")} action={colleagues.length > 0 && <NewGroup />}>
          {groups.map((group) => (
            <li key={group.id}>
              <Entry
                conversation={group}
                href={`#/messages/${group.id}`}
                isOpen={group === open}
                picture={<Faces conversation={group} />}
              />
            </li>
          ))}
        </Group>
      </div>
    </nav>
  );
}

function Group(props: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={props.title} className="flex flex-col gap-1">
      <header className="flex h-7 items-center justify-between pr-1 pl-3">
        <h3 className="text-muted-foreground text-xs">{props.title}</h3>
        {props.action}
      </header>
      <ul className="flex flex-col gap-0.5">{props.children}</ul>
    </section>
  );
}

/** Two people of a group overlap, from corner to corner. */
function Faces({ conversation: { people } }: { conversation: Conversation }) {
  const me = rememberedActor()?.id;
  const others = people.filter((person) => person.id !== me);
  const faces = (others.length ? others : people).slice(0, 2);
  return faces.map((face, index) => (
    <span
      key={face.id}
      className={cn(
        "inline-flex",
        faces.length > 1 && "absolute rounded-full ring-2 ring-background",
        faces.length > 1 && (index ? "right-0 bottom-0" : "top-0 left-0"),
      )}
    >
      <Person actor={face} size={faces.length > 1 ? "sm" : "default"} />
    </span>
  ));
}

interface EntryProps {
  conversation: Conversation;
  href: string;
  isOpen: boolean;
  picture: ReactNode;
  /** Instead of the title. */
  name?: ReactNode;
}

function Entry({ conversation, href, isOpen, picture, name }: EntryProps) {
  const { title, people, latest, unread } = conversation;
  const me = rememberedActor()?.id;
  const actors = useActors();
  const today = useToday();
  const author = latest && actors.find((actor) => actor.id === latest.createdBy);
  const isGroup = people.filter((person) => person.id !== me).length > 1;
  const by =
    author?.id === me ? `${t("You")}: ` : isGroup && author ? `${author.name.split(" ")[0]}: ` : "";
  const at = latest?.createdAt;
  return (
    <Item
      size="xs"
      className={cn("px-3 py-2", isOpen && "bg-muted")}
      render={<a href={href} aria-current={isOpen ? "page" : undefined} />}
    >
      <ItemMedia className="relative size-8">{picture}</ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className={cn("w-full", unread === 0 && "font-normal")}>
          <span className="flex min-w-0 flex-1">
            {name ?? <span className="truncate">{title}</span>}
          </span>
          {at && (
            <time dateTime={at} className="font-normal text-muted-foreground text-xs">
              {dayOf(at) === today ? timeOf(at) : describeDay(dayOf(at), today)}
            </time>
          )}
        </ItemTitle>
        {latest && (
          <ItemDescription className="line-clamp-1">
            {by + (latest.data.body || t("Sent a file"))}
          </ItemDescription>
        )}
      </ItemContent>
      {unread > 0 && (
        <ItemActions>
          <Badge>
            {unread}
            <span className="sr-only"> {t("new")}</span>
          </Badge>
        </ItemActions>
      )}
    </Item>
  );
}

interface ConversationMenuProps {
  conversation: Conversation;
  entity: LocalEntity<"conversation">;
}

function ConversationMenu({ conversation, entity }: ConversationMenuProps) {
  const { leave } = useConversationActions();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={t("More actions")} />}
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setIsOpen(true)}>
              <UsersIcon />
              {t("Name and people")}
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
              {t("Leave conversation")}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t("Name and people")}</SheetTitle>
            <SheetDescription>
              {t("Whoever you add can read everything that was said before.")}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6">
            <ConversationPeople conversation={conversation} entity={entity} />
          </div>
          <SheetFooter>
            <SheetClose render={<Button />}>{t("Close")}</SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ConversationPeople({ conversation, entity }: ConversationMenuProps) {
  const { id, people } = conversation;
  const { invite } = useConversationActions();
  const actors = useActors();
  const name = fieldOf("conversation", "name");
  const others = useColleagues().filter((actor) => !people.some((each) => each.id === actor.id));
  return (
    <FieldGroup>
      {name && (
        <Field>
          <FieldLabel htmlFor="conversation-name">{t("Name")}</FieldLabel>
          <div className="relative">
            <FieldInput id="conversation-name" entity={entity as LocalEntity} field={name} />
            <Mark id={id} field={name.name} />
          </div>
        </Field>
      )}
      <ul aria-label={t("Taking part")} className="flex flex-col gap-2">
        {people.map((actor) => (
          <li key={actor.id} className="flex min-h-8 items-center gap-2 text-sm">
            <Person actor={actor} size="default" />
            {displayName(actor, actors, language)}
          </li>
        ))}
        {others.map((actor) => (
          <li key={actor.id} className="flex min-h-8 items-center gap-2 text-sm">
            <Person actor={actor} size="default" />
            <span className="flex-1 text-muted-foreground">
              {displayName(actor, actors, language)}
            </span>
            <Button
              variant="outline"
              size="sm"
              aria-label={t("Add {name}", { name: displayName(actor, actors, language) })}
              onClick={() => invite(id, actor.id)}
            >
              {t("Add")}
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

function NewGroup() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("New group")}
        title={t("New group")}
        className="text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <PlusIcon />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t("New group")}</SheetTitle>
            <SheetDescription>{t("Only those who take part can read it.")}</SheetDescription>
          </SheetHeader>
          <GroupForm onDone={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function GroupForm({ onDone }: { onDone: () => void }) {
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
    <form onSubmit={create} className="flex min-h-0 flex-1 flex-col">
      <FieldGroup className="min-h-0 flex-1 overflow-y-auto px-6">
        <Field>
          <FieldLabel htmlFor="group-name">{t("Name")}</FieldLabel>
          <Input
            id="group-name"
            name="name"
            maxLength={500}
            placeholder={t("What it is about (optional)")}
            autoComplete="off"
          />
        </Field>
        <FieldSet>
          <FieldLegend variant="label">{t("With")}</FieldLegend>
          <FieldGroup data-slot="checkbox-group" className="gap-3">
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
                  {displayName(actor, actors, language)}
                </FieldLabel>
              </Field>
            ))}
          </FieldGroup>
        </FieldSet>
      </FieldGroup>
      <SheetFooter className="flex-row justify-end border-t py-4">
        <SheetClose render={<Button variant="outline" />}>{t("Cancel")}</SheetClose>
        <Button type="submit" disabled={chosen.length === 0}>
          {t("Create")}
        </Button>
      </SheetFooter>
    </form>
  );
}
