import { displayName, readUtterance, UTTERANCES, type Utterance } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useCallback, useEffect, useRef } from "react";
import { Map as YMap } from "yjs";
import { toast } from "@/components/ui/toast";
import { language, t } from "@/lib/i18n";
import { endOf, namesOf, type Speaker, utterancesOf } from "@/lib/recorded";
import { askRecorder, type Recorded, type VoicePerson } from "@/lib/recorder";
import { isPageOf, navigate } from "@/lib/route";
import { rememberedActor } from "@/lib/session";
import { useRecorder } from "./use-recorder";
import { useClient } from "./use-sync";

const transcriptOf = (meetingId: string) => `/meetings/${meetingId}?part=transcript`;

/** Everybody the app may recognize, with the names they have now. */
export function personOf(
  client: SyncClient,
  { actorId, contactId, name }: PersonIds,
): VoicePerson | undefined {
  const actor = client.actors.find(({ id }) => id === actorId);
  if (actor) {
    return { kind: "member", id: actor.id, name: displayName(actor, client.actors, language) };
  }
  const contact = contactOf(client, contactId);
  if (contact) return { kind: "contact", id: contact.id, name: contact.data.name };
  return name ? { kind: "name", id: "", name } : undefined;
}

const contactOf = (client: SyncClient, id: string | null | undefined) => {
  const found = client.get(id ?? "");
  return found?.type === "contact" ? (found as LocalEntity<"contact">) : undefined;
};

interface PersonIds {
  actorId?: string | null;
  contactId?: string | null;
  name?: string | null;
}

const attendeesOf = (client: SyncClient, meetingId: string) =>
  client.list("attendee").filter(({ data }) => data.meetingId === meetingId);

/** The attendee that is this person. Whoever is recognized took part, so they become one. */
export async function attendeeFor(client: SyncClient, meetingId: string, person: VoicePerson) {
  const known = attendeesOf(client, meetingId).find(({ data }) => {
    if (person.kind === "member") return data.actorId === person.id;
    if (person.kind === "contact") return data.contactId === person.id;
    return data.name?.toLowerCase() === person.name.toLowerCase();
  });
  if (known) return known.id;
  if (person.kind === "member") {
    return client.create("attendee", { meetingId, actorId: person.id });
  }
  if (person.kind === "contact") {
    return client.create("attendee", { meetingId, contactId: person.id });
  }
  return client.create("attendee", { meetingId, name: person.name });
}

/** Somebody may have been removed since their voice was learned. */
const isStillHere = (client: SyncClient, { kind, id }: VoicePerson) =>
  kind === "name" ||
  (kind === "member"
    ? client.actors.some((actor) => actor.id === id && !actor.disabled)
    : contactOf(client, id) !== undefined);

/** Writes what the app has understood into the transcript of its meeting. */
async function write(client: SyncClient, recorded: Recorded) {
  let { meetingId } = recorded;
  if (!client.get(meetingId)) {
    // Somebody has deleted the meeting meanwhile. What was said is still worth something.
    meetingId = await client.create("meeting", {
      title: recorded.title || t("Meeting"),
      startsAt: new Date(recorded.startedAt).toISOString(),
    });
  }
  const [transcript] = client
    .list("transcript")
    .filter(({ data }) => data.meetingId === meetingId)
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1));
  const id = transcript?.id ?? (await client.create("transcript", { meetingId }));
  const body = await client.openBody("transcript", id);
  const list = body.doc.getArray<YMap<unknown>>(UTTERANCES);
  const before = list.toArray().flatMap((entry) => readUtterance(entry) ?? []);

  const labels: Record<string, string> = {};
  const written = new Map(before.map((each): [string, Utterance] => [each.id, each]));
  if (recorded.lines.some((line) => written.has(line.id))) {
    // The app was closed before it knew that all of this is saved.
    for (const line of recorded.lines) {
      const there = written.get(line.id);
      if (there) labels[line.voice] ??= there.speaker;
    }
  } else {
    const names = namesOf({
      recorded: {
        ...recorded,
        voices: recorded.voices.map(({ person, ...voice }) =>
          person && isStillHere(client, person) ? { ...voice, person } : voice,
        ),
      },
      me: personOf(client, { actorId: rememberedActor()?.id ?? null }),
      taken: before.map(({ speaker }) => speaker),
      nameOfUnknown: (number) => t("Person {number}", { number }),
    });
    const attendees = await attendeesFor(client, meetingId, names);
    const utterances = utterancesOf(recorded, names, attendees, endOf(before));
    list.push(utterances.map((each) => new YMap<unknown>(Object.entries(each))));
    for (const [voice, { label }] of names) labels[voice] = label;
  }
  await body.flush();
  body.close();
  await askRecorder("keep", { id: recorded.id, meetingId, labels });
  return meetingId;
}

async function attendeesFor(
  client: SyncClient,
  meetingId: string,
  names: ReadonlyMap<string, Speaker>,
) {
  const attendees = new Map<string, string>();
  // One after the other: one person can have two voices, in the room and at the computer.
  for (const [voice, { person }] of names) {
    if (person) attendees.set(voice, await attendeeFor(client, meetingId, person));
  }
  return attendees;
}

/** Takes every recording the app has understood, once for each account and wherever somebody is at the moment. */
export function useTakeRecordings() {
  const client = useClient();
  const done = useRecorder()?.done;
  const taken = useRef(new Set<string>());
  useEffect(() => {
    for (const { id, meetingId } of done ?? []) {
      if (taken.current.has(id)) continue;
      taken.current.add(id);
      void take(client, id, meetingId).catch(() => {
        // Nothing is lost: the app still has it, and offers it again.
        setTimeout(() => taken.current.delete(id), 30_000);
      });
    }
  }, [client, done]);
}

async function take(client: SyncClient, id: string, meetingId: string) {
  const people = attendeesOf(client, meetingId).flatMap(({ data }) => personOf(client, data) ?? []);
  const me = personOf(client, { actorId: rememberedActor()?.id ?? null });
  const recorded = await askRecorder("result", { id, people: me ? [...people, me] : people });
  if (!recorded) return;
  if (!recorded.lines.length) {
    await askRecorder("remove", { id });
    toast.add({ title: t("Nobody could be heard in the recording.") });
    return;
  }
  const place = await write(client, recorded);
  if (isPageOf(place)) return;
  const note = toast.add({
    title: t("The transcript is ready"),
    actionProps: {
      children: t("Open"),
      onClick: () => {
        navigate(transcriptOf(place));
        toast.close(note);
      },
    },
  });
}

const MINUTE = 60_000;

/** The meeting that is going on right now, if there is only one. */
function currentMeeting(client: SyncClient) {
  const now = Date.now();
  const mine = rememberedActor()?.id;
  const running = client.list("meeting").filter(({ id, data }) => {
    if (!data.startsAt) return false;
    const start = Date.parse(data.startsAt);
    const end = data.endsAt ? Date.parse(data.endsAt) : start + 60 * MINUTE;
    if (now < start - 10 * MINUTE || now > end) return false;
    return attendeesOf(client, id).some(({ data }) => data.actorId === mine);
  });
  return running.length === 1 ? running[0] : undefined;
}

/** Records a meeting. Without one, it is the one that is going on, or a new one. */
export function useStartRecording() {
  const client = useClient();
  const running = useRecorder()?.recording?.meetingId;
  return useCallback(
    async (known?: { id: string; title: string }) => {
      if (running) return navigate(`/meetings/${running}`);
      let meeting = known;
      if (!meeting) {
        const current = currentMeeting(client);
        if (current) meeting = { id: current.id, title: current.data.title };
      }
      if (!meeting) {
        const title = t("Meeting");
        const id = await client.create("meeting", { title, startsAt: new Date().toISOString() });
        const me = rememberedActor();
        if (me) await client.create("attendee", { meetingId: id, actorId: me.id });
        meeting = { id, title };
      }
      if (!isPageOf(meeting.id)) navigate(`/meetings/${meeting.id}?part=notes`);
      await askRecorder("start", { meetingId: meeting.id, title: meeting.title });
    },
    [client, running],
  );
}
