import { addDays } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { dayOfMeeting } from "./meetings";
import { rememberLast } from "./remember";

/** After that many days without a meeting, somebody may wonder how a person is doing. */
const QUIET_DAYS = 42;

/** On which days people from outside met with somebody from here, by the contact. */
const daysByContact = rememberLast(
  (attendees: readonly LocalEntity<"attendee">[], meetings: readonly LocalEntity<"meeting">[]) => {
    const days = new Map(meetings.map(({ id, data }) => [id, dayOfMeeting(data)]));
    const found = new Map<string, string[]>();
    for (const { data } of attendees) {
      const day = days.get(data.meetingId);
      if (!data.contactId || !day) continue;
      found.set(data.contactId, [...(found.get(data.contactId) ?? []), day]);
    }
    return found;
  },
);

const daysOf = (client: SyncClient, contactId: string) =>
  daysByContact(client.list("attendee"), client.list("meeting")).get(contactId) ?? [];

/** The day of the last meeting with a contact. */
export const lastMet = (client: SyncClient, contactId: string, today: string) =>
  daysOf(client, contactId)
    .filter((day) => day <= today)
    .toSorted()
    .at(-1);

/** There were meetings with them, but none for weeks, and none is planned. */
export function isQuiet(client: SyncClient, contactId: string, today: string) {
  const last = lastMet(client, contactId, today);
  const isPlanned = daysOf(client, contactId).some((day) => day > today);
  return last !== undefined && last < addDays(today, -QUIET_DAYS) && !isPlanned;
}
