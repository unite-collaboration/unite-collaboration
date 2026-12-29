import { displayName, type Utterance } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { useCallback, useEffect, useRef } from "react";
import { Map as YMap } from "yjs";
import { toast } from "@/components/ui/toast";
import { language, t } from "@/lib/i18n";
import { endOf, namesOf, type Speaker, utterancesOf } from "@/lib/recorded";
import { askRecorder, type Recorded, type VoicePerson } from "@/lib/recorder";
import { isPageOf, navigate, queryNow } from "@/lib/route";
import { rememberedActor } from "@/lib/session";
import { shareVoices } from "@/lib/shared-voices";
import { openTranscript } from "./use-add-transcript";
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

const knownAttendee = (client: SyncClient, meetingId: string, person: VoicePerson) =>
  attendeesOf(client, meetingId).find(({ data }) => {
    if (person.kind === "member") return data.actorId === person.id;
    if (person.kind === "contact") return data.contactId === person.id;
    return data.name?.toLowerCase() === person.name.toLowerCase();
  });

/** The attendee that is this person. Whoever is recognized took part, so they become one. */
export async function attendeeFor(client: SyncClient, meetingId: string, person: VoicePerson) {
  const known = knownAttendee(client, meetingId, person);
  if (known) return known.id;
  if (person.kind === "member") {
    return client.create("attendee", { meetingId, actorId: person.id });
  }
  if (person.kind === "contact") {
    return client.create("attendee", { meetingId, contactId: person.id });
  }
  return client.create("attendee", { meetingId, name: person.name });
}

/** By the name they have now: the app knows none for a voice that somebody else has named. Nobody if they were removed since. */
function personNow(client: SyncClient, person: VoicePerson | undefined) {
  if (person?.kind !== "member") {
    return person?.kind === "contact" ? personOf(client, { contactId: person.id }) : person;
  }
  const isHere = client.actors.some(({ id, disabled }) => id === person.id && !disabled);
  return isHere ? personOf(client, { actorId: person.id }) : undefined;
}

/** Writes what the app has understood into the transcript of its meeting. */
async function write(client: SyncClient, recorded: Recorded) {
  let { meetingId } = recorded;
  if (!client.get(meetingId)) {
    // Somebody has deleted the meeting meanwhile. What was said is still worth something.
    meetingId =
      (recorded.meetingId ? undefined : meetingAt(client, recorded.startedAt)?.id) ??
      (await createMeeting(client, recorded.title || t("Meeting"), recorded.startedAt));
  }
  const { body, list, before } = await openTranscript(client, meetingId);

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
        voices: recorded.voices.map(({ person: known, ...voice }) => {
          const person = personNow(client, known);
          return person ? { ...voice, person } : voice;
        }),
      },
      me: personOf(client, { actorId: rememberedActor()?.id ?? null }),
      before,
      attendeeOf: (person) => knownAttendee(client, meetingId, person)?.id,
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
  for (const [voice, { person, attendeeId }] of names) {
    if (attendeeId) attendees.set(voice, attendeeId);
    else if (person) attendees.set(voice, await attendeeFor(client, meetingId, person));
  }
  return attendees;
}

/** Takes every recording the app has understood, once for each account and wherever somebody is at the moment. */
export function useTakeRecordings() {
  const client = useClient();
  const done = useRecorder()?.done;
  const taken = useRef(new Set<string>());
  // One after the other: two parts of the same meeting have to follow each other.
  const last = useRef(Promise.resolve());
  useEffect(() => {
    for (const { id, meetingId } of done ?? []) {
      if (taken.current.has(id)) continue;
      taken.current.add(id);
      last.current = last.current
        .then(() => take(client, id, meetingId))
        .catch(() => {
          // Nothing is lost: the app still has it, and offers it again.
          setTimeout(() => taken.current.delete(id), 30_000);
        });
    }
  }, [client, done]);
  useMeetingOfLooseRecording();
}

async function take(client: SyncClient, id: string, meetingId: string) {
  // What the others have named meanwhile. Without a connection, what is here already has to do.
  await Promise.race([shareVoices(), new Promise((done) => setTimeout(done, 5_000))]);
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
  // Whoever takes notes in the meeting meanwhile would not notice.
  if (isPageOf(place) && queryNow("part") === "transcript") return;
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

async function createMeeting(client: SyncClient, title: string, startsAt: number) {
  const id = await client.create("meeting", { title, startsAt: new Date(startsAt).toISOString() });
  const me = rememberedActor();
  if (me) await client.create("attendee", { meetingId: id, actorId: me.id });
  return id;
}

/** Whatever was started from the lock screen gets a meeting as soon as somebody opens the app. */
function useMeetingOfLooseRecording() {
  const client = useClient();
  const recording = useRecorder()?.recording;
  const looseId = recording?.meetingId === "" ? recording.id : undefined;
  const seconds = useRef(0);
  seconds.current = recording?.seconds ?? 0;
  const found = useRef<string>(undefined);
  useEffect(() => {
    if (!looseId || found.current === looseId) return;
    found.current = looseId;
    void (async () => {
      const startedAt = Date.now() - seconds.current * 1_000;
      const known = meetingAt(client, startedAt);
      const title = known?.data.title ?? t("Meeting");
      const meetingId = known?.id ?? (await createMeeting(client, title, startedAt));
      await askRecorder("assign", { id: looseId, meetingId, title });
    })();
  }, [client, looseId]);
}

/** The meeting that is going on at that time, if there is only one. */
function meetingAt(client: SyncClient, now: number) {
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
      // From the lock screen: it gets its meeting in a moment.
      if (running === "") return;
      let meeting = known;
      if (!meeting) {
        const current = meetingAt(client, Date.now());
        if (current) meeting = { id: current.id, title: current.data.title };
      }
      if (!meeting) {
        const title = t("Meeting");
        meeting = { id: await createMeeting(client, title, Date.now()), title };
      }
      if (!isPageOf(meeting.id)) navigate(`/meetings/${meeting.id}?part=notes`);
      await askRecorder("start", { meetingId: meeting.id, title: meeting.title });
    },
    [client, running],
  );
}
