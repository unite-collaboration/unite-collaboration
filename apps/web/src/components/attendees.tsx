import { displayName } from "@unite/contracts";
import { UserPlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useSync } from "@/hooks/use-sync";
import { titleOf } from "@/lib/links";
import { Section } from "./section";

/** Who takes part: members, contacts, or just a name. */
export function Attendees({ meetingId }: { meetingId: string }) {
  const client = useSync();
  const [isAdding, setIsAdding] = useState(false);
  const [text, setText] = useState("");
  const { actors } = client;
  const attendees = client.list("attendee").filter(({ data }) => data.meetingId === meetingId);
  const taken = new Set(attendees.flatMap(({ data }) => [data.actorId, data.contactId]));
  const nameOf = ({ actorId, contactId, name }: (typeof attendees)[number]["data"]) =>
    name ?? actors.find(({ id }) => id === actorId)?.name ?? titleOf(client.get(contactId ?? ""));
  const members = actors.filter(({ id, disabled }) => !disabled && !taken.has(id));
  const contacts = client.list("contact").filter(({ id }) => !taken.has(id));

  function add(who: { actorId: string } | { contactId: string } | { name: string }) {
    void client.create("attendee", { meetingId, ...who });
    setIsAdding(false);
    setText("");
  }

  return (
    <Section
      title="Attendees"
      note={attendees.length || undefined}
      action={
        <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
          <UserPlusIcon data-icon="inline-start" />
          Add
        </Button>
      }
    >
      {attendees.length === 0 && <p className="text-muted-foreground">Nobody yet.</p>}
      <ul className="flex flex-wrap gap-2 empty:hidden">
        {attendees.map(({ id, data }) => (
          <li key={id}>
            <Badge variant="secondary" className="h-7 pr-0.5">
              {nameOf(data)}
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove ${nameOf(data)}`}
                onClick={() => void client.delete("attendee", id)}
              >
                <XIcon />
              </Button>
            </Badge>
          </li>
        ))}
      </ul>
      <CommandDialog
        open={isAdding}
        onOpenChange={setIsAdding}
        title="Add an attendee"
        description="Choose a member or a contact, or write a name."
      >
        <Command>
          <CommandInput placeholder="Name" value={text} onValueChange={setText} />
          <CommandList>
            {members.length > 0 && (
              <CommandGroup heading="Members">
                {members.map((actor) => (
                  <CommandItem
                    key={actor.id}
                    value={actor.id}
                    keywords={[actor.name]}
                    onSelect={() => add({ actorId: actor.id })}
                  >
                    {displayName(actor, actors)}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {contacts.length > 0 && (
              <CommandGroup heading="Contacts">
                {contacts.map((contact) => (
                  <CommandItem
                    key={contact.id}
                    value={contact.id}
                    keywords={[contact.data.name]}
                    onSelect={() => add({ contactId: contact.id })}
                  >
                    {contact.data.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {text.trim() && (
              <CommandGroup heading="Somebody else" forceMount>
                <CommandItem
                  forceMount
                  value="just-a-name"
                  onSelect={() => add({ name: text.trim().slice(0, 500) })}
                >
                  Add “{text.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </Section>
  );
}
