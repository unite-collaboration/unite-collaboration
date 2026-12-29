import { displayName } from "@unite/contracts";
import { CheckIcon, ContactIcon, UserIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import type { Participant } from "@/hooks/use-attendees";
import { useSync } from "@/hooks/use-sync";
import { language, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { ParticipantFace } from "./participant-face";
import { Person } from "./presence";

export type Somebody = { actorId: string } | { contactId: string } | { name: string };

interface PeopleCommandProps {
  /** Members and contacts that are left out, because they are there already. */
  taken: ReadonlySet<string | null>;
  onChoose: (who: Somebody) => void;
  /** What somebody can do with only a name, if that is enough. */
  nameLabel?: (name: string) => string;
  /** The attendees of the meeting come first, if there is one of them to choose. */
  attendees?: readonly Participant[];
  chosenId?: string | undefined;
  onChooseAttendee?: (id: string) => void;
  children?: ReactNode;
}

/** Everybody who can be named: attendees, members, contacts, and whoever is only a name. */
export function PeopleCommand(props: PeopleCommandProps) {
  const {
    taken,
    onChoose,
    nameLabel,
    attendees = [],
    chosenId,
    onChooseAttendee,
    children,
  } = props;
  const client = useSync();
  const [text, setText] = useState("");
  const { actors } = client;
  const members = actors.filter(({ id, disabled }) => !disabled && !taken.has(id));
  const contacts = client.list("contact").filter(({ id }) => !taken.has(id));

  function choose(who: Somebody) {
    onChoose(who);
    setText("");
  }

  return (
    <Command>
      <CommandInput
        placeholder={t("Name")}
        aria-label={t("Choose a member or a contact, or write a name.")}
        value={text}
        onValueChange={setText}
      />
      <CommandList>
        {attendees.length > 0 && (
          <CommandGroup heading={t("Attendees")}>
            {attendees.map(({ id, name, ...who }) => (
              <CommandItem
                key={id}
                value={id}
                keywords={[name]}
                onSelect={() => onChooseAttendee?.(id)}
              >
                <ParticipantFace who={who} />
                <span className="truncate">{name}</span>
                {id === chosenId && <CheckIcon className="ml-auto" />}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {members.length > 0 && (
          <CommandGroup heading={t("Members")}>
            {members.map((actor) => (
              <CommandItem
                key={actor.id}
                value={actor.id}
                keywords={[actor.name]}
                onSelect={() => choose({ actorId: actor.id })}
              >
                <Person actor={actor} />
                <span className="truncate">{displayName(actor, actors, language)}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {contacts.length > 0 && (
          <CommandGroup heading={t("Contacts")}>
            {contacts.map(({ id, data }) => (
              <CommandItem
                key={id}
                value={id}
                keywords={[data.name]}
                onSelect={() => choose({ contactId: id })}
              >
                <ContactIcon className="text-muted-foreground" />
                <span className="truncate">{data.name}</span>
                <span className="truncate text-muted-foreground text-xs">
                  {titleOf(client.get(data.companyId ?? ""))}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {nameLabel && text.trim() && (
          <CommandGroup heading={t("Somebody else")} forceMount>
            <CommandItem
              forceMount
              value="just-a-name"
              onSelect={() => choose({ name: text.trim().slice(0, 500) })}
            >
              <UserIcon className="text-muted-foreground" />
              {nameLabel(text.trim())}
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
      {children}
    </Command>
  );
}
