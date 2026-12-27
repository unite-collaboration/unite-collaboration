import { type Actor, displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ContactIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useClient, useSync } from "@/hooks/use-sync";
import { language, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { Chip } from "./chip";
import { PeopleCommand } from "./people-command";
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
  const client = useClient();
  const taken = new Set(attendees.flatMap(({ data }) => [data.actorId, data.contactId]));

  return (
    <Popover>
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
        <PeopleCommand
          taken={taken}
          onChoose={(who) => void client.create("attendee", { meetingId, ...who })}
          nameLabel={(name) => t("Add “{name}”", { name })}
        />
      </PopoverContent>
    </Popover>
  );
}
