import { type Actor, displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ContactIcon, PlusIcon, UserIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSync } from "@/hooks/use-sync";
import { language, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { Chip } from "./chip";
import { Person } from "./presence";
import { Section } from "./section";
import { Sideways } from "./sideways";

/** Who takes part, in one line that moves sideways: members, then contacts, then those who are just a name. */
export function Attendees({ meetingId }: { meetingId: string }) {
  const client = useSync();
  const { actors } = client;
  const attendees = client.list("attendee").filter(({ data }) => data.meetingId === meetingId);
  const members = attendees.flatMap(({ id, data }) => {
    const actor = actors.find((each) => each.id === data.actorId);
    return actor ? [{ id, actor }] : [];
  });
  const contacts = attendees.flatMap(({ id, data }) => {
    const contact = data.contactId ? client.get(data.contactId) : undefined;
    return contact ? [{ id, contact }] : [];
  });
  const others = attendees.filter(({ data }) => data.name);
  const row = useRef<HTMLDivElement>(null);
  const known = useRef(attendees.length);
  useEffect(() => {
    // Shows whom somebody has just added.
    if (attendees.length > known.current) row.current?.scrollTo({ left: row.current.scrollWidth });
    known.current = attendees.length;
  }, [attendees.length]);
  const remove = (id: string) => void client.delete("attendee", id);

  return (
    <Section title={t("Attendees")} note={attendees.length || undefined}>
      <div className="flex items-center">
        <Sideways ref={row} fades>
          <ul className="flex w-max items-center gap-2 pr-3 *:shrink-0">
            {members.map(({ id, actor }) => (
              <Chip
                key={id}
                name={displayName(actor, actors, language)}
                kind={t("Member")}
                href={hrefOfPerson(actor)}
                icon={<Person actor={actor} />}
                className="border-transparent bg-secondary pl-1"
                removeLabel={t("Remove {name}", { name: displayName(actor, actors, language) })}
                onRemove={() => remove(id)}
              />
            ))}
            {contacts.map(({ id, contact }) => (
              <Chip
                key={id}
                record={contact.id}
                name={titleOf(contact)}
                kind={t("Contact")}
                href={hrefOf(contact)}
                icon={<ContactIcon aria-hidden="true" className="text-muted-foreground" />}
                removeLabel={t("Remove {name}", { name: titleOf(contact) })}
                onRemove={() => remove(id)}
              />
            ))}
            {others.map(({ id, data }) => (
              <Chip
                key={id}
                name={data.name ?? ""}
                kind={t("Somebody else")}
                className="bg-transparent pl-3 font-normal text-muted-foreground"
                removeLabel={t("Remove {name}", { name: data.name ?? "" })}
                onRemove={() => remove(id)}
              />
            ))}
          </ul>
        </Sideways>
        {/* Never out of sight, however many there are. */}
        <div className="shrink-0">
          <AddAttendee meetingId={meetingId} attendees={attendees} />
        </div>
      </div>
    </Section>
  );
}

/** Where to reach a member: what was said to them, or for oneself, the own settings. */
function hrefOfPerson({ id, kind, disabled }: Actor) {
  if (kind !== "human" || disabled) return undefined;
  return id === rememberedActor()?.id ? "/settings" : `/messages/${id}`;
}

interface AddAttendeeProps {
  meetingId: string;
  attendees: readonly LocalEntity<"attendee">[];
}

/** Looks like one more of them. It stays open, because there is rarely only one to add. */
function AddAttendee({ meetingId, attendees }: AddAttendeeProps) {
  const client = useSync();
  const [text, setText] = useState("");
  const { actors } = client;
  const taken = new Set(attendees.flatMap(({ data }) => [data.actorId, data.contactId]));
  const members = actors.filter(({ id, disabled }) => !disabled && !taken.has(id));
  const contacts = client.list("contact").filter(({ id }) => !taken.has(id));

  function add(who: { actorId: string } | { contactId: string } | { name: string }) {
    void client.create("attendee", { meetingId, ...who });
    setText("");
  }

  return (
    <Popover onOpenChange={(open) => !open && setText("")}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="border-muted-foreground/40 border-dashed px-3 font-normal text-muted-foreground hover:border-ring hover:text-foreground"
          />
        }
      >
        <PlusIcon data-icon="inline-start" />
        {t("Add")}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={t("Add an attendee")} className="p-0">
        <Command>
          <CommandInput
            placeholder={t("Name")}
            aria-label={t("Choose a member or a contact, or write a name.")}
            value={text}
            onValueChange={setText}
          />
          <CommandList>
            {members.length > 0 && (
              <CommandGroup heading={t("Members")}>
                {members.map((actor) => (
                  <CommandItem
                    key={actor.id}
                    value={actor.id}
                    keywords={[actor.name]}
                    onSelect={() => add({ actorId: actor.id })}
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
                    onSelect={() => add({ contactId: id })}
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
            {text.trim() && (
              <CommandGroup heading={t("Somebody else")} forceMount>
                <CommandItem
                  forceMount
                  value="just-a-name"
                  onSelect={() => add({ name: text.trim().slice(0, 500) })}
                >
                  <UserIcon className="text-muted-foreground" />
                  {t("Add “{name}”", { name: text.trim() })}
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
