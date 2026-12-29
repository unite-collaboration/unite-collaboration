import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMemo } from "react";
import { language } from "@/lib/i18n";
import { useActors, useClient, useList } from "./use-sync";

export interface Participant {
  /** Of the attendee, not of the person. */
  id: string;
  name: string;
  actorId: string | null;
  contactId: string | null;
  companyId: string | null;
}

/** Who took part in a meeting, by the names they have now. */
export function useAttendees(meetingId: string): Participant[] {
  const client = useClient();
  const actors = useActors();
  const contacts = useList("contact");
  const attendees = useList("attendee");
  // With `contacts`, because one can get another name.
  return useMemo(
    () =>
      attendees.flatMap(({ id, data }) => {
        if (data.meetingId !== meetingId) return [];
        const actor = actors.find((each) => each.id === data.actorId);
        const contact = client.get(data.contactId ?? "") as LocalEntity<"contact"> | undefined;
        const name = actor
          ? displayName(actor, actors, language)
          : (contact?.data.name ?? data.name);
        if (!name) return [];
        return [
          {
            id,
            name,
            actorId: actor?.id ?? null,
            contactId: data.contactId,
            companyId: contact?.data.companyId ?? null,
          },
        ];
      }),
    [client, actors, contacts, attendees, meetingId],
  );
}
