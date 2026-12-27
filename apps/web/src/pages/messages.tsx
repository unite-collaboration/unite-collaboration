import { displayName, inWords } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  FootprintsIcon,
  LogOutIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { FieldInput } from "@/components/field-input";
import { NewCount } from "@/components/new-count";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import {
  Panel,
  PanelClose,
  PanelContent,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelTitle,
} from "@/components/panel";
import { Here, Mark, Person } from "@/components/presence";
import { Thread } from "@/components/thread";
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
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import {
  type Colleague,
  type Conversation,
  useContacts,
  useConversationActions,
} from "@/hooks/use-conversations";
import { follow } from "@/hooks/use-following";
import { useActors } from "@/hooks/use-sync";
import { dayOf, useToday } from "@/hooks/use-today";
import { describeDay, fieldOf, timeOf } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { navigate } from "@/lib/route";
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
    navigate(`/messages/${started}`, { replace: true });
    return started;
  }

  const people = <People colleagues={colleagues} groups={groups} open={open} />;
  return (
    <Page
      title={open?.title ?? t("Messages")}
      {...(open && { parents: [{ title: t("Messages"), href: "/messages" }] })}
      layout="screen"
      meetingPoint={open?.id}
      bar={{
        title: t("Messages"),
        content: people,
        action: colleagues.length > 0 && <NewGroup isSmall />,
      }}
      actions={
        open
          ? open.entity && (
              <ConversationMenu
                conversation={open}
                entity={open.entity}
                {...(colleague?.isHere && { followId: colleague.actor.id })}
              />
            )
          : // Elsewhere it is above the list.
            colleagues.length > 0 && (
              <div className="md:hidden">
                <NewGroup />
              </div>
            )
      }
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
            <Nothing icon={MessageCircleIcon} title={t("Whom do you want to write to?")}>
              {t("Only those who take part can read it.")}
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

/**
 * Whoever wrote last comes first, a person or a group. Those nobody has written to yet are below: a name is enough to begin.
 */
function People({ colleagues, groups, open }: PeopleProps) {
  const isQuiet = ({ conversation }: Colleague) => !conversation.latest;
  const said = [
    ...colleagues.filter((each) => !isQuiet(each)),
    ...groups.map((conversation) => ({ conversation, actor: undefined, isHere: false })),
  ].toSorted((a, b) => lastAt(b.conversation).localeCompare(lastAt(a.conversation)));
  const quiet = colleagues.filter(isQuiet);
  const entryOf = ({ conversation, actor, isHere }: (typeof said)[number]) => (
    <Entry
      key={actor?.id ?? conversation.id}
      conversation={conversation}
      href={`/messages/${conversation.id || actor?.id}`}
      isOpen={conversation === open}
      picture={
        !actor ? (
          <Faces conversation={conversation} />
        ) : isHere ? (
          <Here actor={actor} size="fill" />
        ) : (
          <Person actor={actor} size="fill" />
        )
      }
    />
  );
  return (
    <nav
      aria-label={t("Conversations")}
      className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2 pb-[max(1rem,var(--bottom))] md:gap-4 md:pb-4"
    >
      {colleagues.length === 0 && (
        <p className="px-3 text-muted-foreground text-sm">{t("Nobody else has signed in yet.")}</p>
      )}
      {said.length > 0 && <ul aria-label={t("Messages")}>{said.map(entryOf)}</ul>}
      {quiet.length > 0 && (
        <section aria-label={t("Write to somebody")} className="flex flex-col gap-1">
          {said.length > 0 && (
            <h3 className="px-3 font-semibold text-xl tracking-tight md:font-medium md:text-sm md:tracking-normal">
              {t("Write to somebody")}
            </h3>
          )}
          <ul>{quiet.map(entryOf)}</ul>
        </section>
      )}
    </nav>
  );
}

const lastAt = ({ latest, entity }: Conversation) => latest?.createdAt ?? entity?.createdAt ?? "";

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
        "size-full",
        faces.length > 1 && "absolute size-[68%] rounded-full text-[0.75em] ring-2 ring-background",
        faces.length > 1 && (index ? "right-0 bottom-0" : "top-0 left-0"),
      )}
    >
      <Person actor={face} size="fill" />
    </span>
  ));
}

interface EntryProps {
  conversation: Conversation;
  href: string;
  isOpen: boolean;
  picture: ReactNode;
}

function Entry({ conversation, href, isOpen, picture }: EntryProps) {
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
    <li className="group/person">
      <Item
        size="xs"
        className={cn("relative flex-nowrap gap-3 px-3 py-2.5 max-md:py-3", isOpen && "bg-muted")}
        render={<a href={href} aria-current={isOpen ? "page" : undefined} />}
      >
        <ItemMedia className="relative size-10 self-center! translate-y-0! text-sm max-md:size-13 max-md:text-lg">
          {picture}
        </ItemMedia>
        <ItemContent className="min-w-0 gap-0.5">
          <ItemTitle className="w-full max-md:text-base">
            <span className={cn("min-w-0 flex-1 truncate", unread > 0 && "font-semibold")}>
              {title}
            </span>
            {at && (
              <time
                dateTime={at}
                className="shrink-0 font-normal text-muted-foreground text-xs max-md:text-sm"
              >
                {dayOf(at) === today ? timeOf(at) : describeDay(dayOf(at), today)}
              </time>
            )}
          </ItemTitle>
          {(latest || unread > 0) && (
            <div className="flex min-w-0 items-center gap-2">
              <ItemDescription
                className={cn("line-clamp-1 flex-1", unread > 0 && "text-foreground")}
              >
                {latest && by + (inWords(latest.data.body) || t("Sent a file"))}
              </ItemDescription>
              {unread > 0 && <NewCount count={unread} />}
            </div>
          )}
        </ItemContent>
        {/* Between two people, from where the names begin. */}
        <span
          aria-hidden="true"
          className="absolute right-3 -bottom-px left-19 h-px bg-border group-last/person:hidden md:hidden"
        />
      </Item>
    </li>
  );
}

interface ConversationMenuProps {
  conversation: Conversation;
  entity: LocalEntity<"conversation">;
  /** Whoever it is with, while they are here. */
  followId?: string;
}

function ConversationMenu({ conversation, entity, followId }: ConversationMenuProps) {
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
            {followId && (
              <DropdownMenuItem onClick={() => follow(followId)}>
                <FootprintsIcon />
                {t("Follow through the app")}
              </DropdownMenuItem>
            )}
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
                navigate("/messages");
                leave(conversation);
              }}
            >
              <LogOutIcon />
              {t("Leave conversation")}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Panel open={isOpen} onOpenChange={setIsOpen}>
        <PanelContent hasClose={false}>
          <PanelHeader>
            <PanelTitle>{t("Name and people")}</PanelTitle>
            <PanelDescription>
              {t("Whoever you add can read everything that was said before.")}
            </PanelDescription>
          </PanelHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6">
            <ConversationPeople conversation={conversation} entity={entity} />
          </div>
          <PanelFooter>
            <PanelClose render={<Button />}>{t("Close")}</PanelClose>
          </PanelFooter>
        </PanelContent>
      </Panel>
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

/** The most important thing to do here, or `isSmall` above a list beside the page. */
function NewGroup({ isSmall = false }: { isSmall?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {isSmall ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("New group")}
          title={t("New group")}
          onClick={() => setOpen(true)}
        >
          <PlusIcon />
        </Button>
      ) : (
        <Button size="sm" aria-label={t("New group")} onClick={() => setOpen(true)}>
          <PlusIcon data-icon="inline-start" />
          {t("New")}
        </Button>
      )}
      <Panel open={open} onOpenChange={setOpen}>
        <PanelContent hasClose={false}>
          <PanelHeader>
            <PanelTitle>{t("New group")}</PanelTitle>
            <PanelDescription>{t("Only those who take part can read it.")}</PanelDescription>
          </PanelHeader>
          <GroupForm onDone={() => setOpen(false)} />
        </PanelContent>
      </Panel>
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
    navigate(`/messages/${id}`);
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
      <PanelFooter className="flex-row justify-end border-t py-4">
        <PanelClose render={<Button variant="outline" />}>{t("Cancel")}</PanelClose>
        <Button type="submit" disabled={chosen.length === 0}>
          {t("Create")}
        </Button>
      </PanelFooter>
    </form>
  );
}
