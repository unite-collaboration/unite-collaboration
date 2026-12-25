import { addDays, hasBegun, type Moment } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { dayOfMeeting, startOfMeeting } from "./meetings";
import { rememberLast } from "./remember";

/** After that many days without a meeting, somebody may wonder how a person is doing. */
const QUIET_DAYS = 42;

type Meeting = LocalEntity<"meeting">;

/** The meetings of people from outside with somebody from here, by the contact, the earliest first. */
const meetingsByContact = rememberLast(
  (attendees: readonly LocalEntity<"attendee">[], meetings: readonly Meeting[]) => {
    const known = new Map(meetings.map((meeting) => [meeting.id, meeting]));
    const found = new Map<string, Meeting[]>();
    for (const { data } of attendees) {
      const meeting = known.get(data.meetingId);
      if (!data.contactId || !meeting || !startOfMeeting(meeting.data)) continue;
      found.set(data.contactId, [...(found.get(data.contactId) ?? []), meeting]);
    }
    for (const each of found.values()) {
      each.sort((a, b) => startOf(a).localeCompare(startOf(b)));
    }
    return found;
  },
);
const startOf = ({ data }: Meeting) => startOfMeeting(data) ?? "";

const meetingsOf = (client: SyncClient, contactId: string) =>
  meetingsByContact(client.list("attendee"), client.list("meeting")).get(contactId) ?? [];

/** The day of the last meeting with a contact. One this afternoon does not count this morning. */
export function lastMet(client: SyncClient, contactId: string, moment: Moment) {
  const last = meetingsOf(client, contactId).findLast(({ data }) => hasBegun(data, moment));
  return last && (dayOfMeeting(last.data) ?? undefined);
}

/** The next meeting with a contact that is planned. */
export const nextMeeting = (client: SyncClient, contactId: string, moment: Moment) =>
  meetingsOf(client, contactId).find(({ data }) => !hasBegun(data, moment));

/** Nobody met them for weeks, or ever, and nothing is planned. */
export function isQuiet(client: SyncClient, contactId: string, moment: Moment) {
  if (nextMeeting(client, contactId, moment)) return false;
  const last = lastMet(client, contactId, moment);
  return !last || last < addDays(moment.today, -QUIET_DAYS);
}
