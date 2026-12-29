import type { Utterance } from "@unite/contracts";
import { useMemo, useRef } from "react";
import type { Somebody } from "@/components/people-command";
import { t } from "@/lib/i18n";
import { askRecorder, type VoicePerson } from "@/lib/recorder";
import { shareVoices } from "@/lib/shared-voices";
import { freeLabel, speakerKey, turnOf } from "@/lib/speakers";
import type { Participant } from "./use-attendees";
import { attendeeFor, personOf } from "./use-recording";
import { useClient } from "./use-sync";
import type { UtteranceChange } from "./use-transcript";

/** Attendees who are there only because somebody chose them here. They go again if that was a mistake. */
const broughtIn = new Set<string>();
/** Voices of which somebody has said who they are not, so that nobody has to say it twice. */
const released = new Set<string>();

/** What is meant: all of a voice, or only one place where it was mistaken for somebody else. */
export interface Meant {
  said: Utterance[];
  isPlace: boolean;
}

/** Says who the voices in a transcript belong to, or that they do not, and lets the app learn from it. */
export function useSpeakers(
  meetingId: string,
  utterances: readonly Utterance[] | undefined,
  attendees: readonly Participant[],
  change: (ids: ReadonlySet<string>, changes: UtteranceChange) => void,
) {
  const client = useClient();
  // Always the same functions, or each of thousands of lines would be drawn again.
  const now = useRef({ utterances: utterances ?? [], attendees });
  now.current = { utterances: utterances ?? [], attendees };

  return useMemo(() => {
    const nameOfUnknown = (number: number) => t("Person {number}", { number });
    const known = () => new Map(now.current.attendees.map((each) => [each.id, each]));

    async function assign({ said, isPlace }: Meant, to?: { id: string; person: VoicePerson }) {
      const all = now.current.utterances;
      const before = known().get(said[0]?.attendeeId ?? "");
      const meant = new Set(said.map(({ id }) => id));
      const rest = all.filter(({ id }) => !meant.has(id));
      const used = new Set(all.map(({ speaker }) => speaker));
      for (const voice of new Set(said.map(({ speaker }) => speaker))) {
        let label = voice;
        if (isPlace) {
          // It was the voice of somebody else, so it no longer counts as this one.
          const theirs = to && rest.find(({ attendeeId }) => attendeeId === to.id);
          label = theirs?.speaker ?? freeLabel(used, nameOfUnknown);
        } else if (before && before.id !== to?.id && isSame(voice, before.name)) {
          // Whoever was recognized gives the voice its name, which is wrong now.
          label = freeLabel(used, nameOfUnknown);
        }
        used.add(label);
        change(new Set(said.filter(({ speaker }) => speaker === voice).map(({ id }) => id)), {
          attendeeId: to?.id ?? null,
          ...(label !== voice && { speaker: label }),
        });
        if (isPlace) continue;
        if (to) released.delete(`${meetingId}/${label}`);
        else released.add(`${meetingId}/${label}`);
        await askRecorder("learn", {
          meetingId,
          speaker: voice,
          ...(to && { person: to.person }),
          ...(label !== voice && { label }),
        });
      }
      const isStillThere = rest.some(({ attendeeId }) => attendeeId === before?.id);
      if (before && before.id !== to?.id && !isStillThere && broughtIn.delete(before.id)) {
        await client.delete("attendee", before.id);
      }
      if (to && !isPlace) await findMore();
      await shareVoices();
    }

    /** Knowing one voice, the app may recognize others in the same meeting. */
    async function findMore() {
      const people = now.current.attendees.flatMap((each) => personOf(client, each) ?? []);
      const found = await askRecorder("matches", { meetingId, people });
      for (const { speaker, person } of found ?? []) {
        if (released.has(`${meetingId}/${speaker}`)) continue;
        const attendees = known();
        const said = now.current.utterances.filter(
          (each) => speakerKey(each, attendees) === `voice/${speaker}`,
        );
        const current = said.length > 0 && personOf(client, idsOf(person));
        if (!current) continue;
        const attendeeId = await attendeeFor(client, meetingId, current);
        change(new Set(said.map(({ id }) => id)), { attendeeId });
      }
    }

    return {
      /** What belongs to a line: this place, and everything else that voice said. */
      around: ({ id }: Utterance): { place: Utterance[]; voice: Utterance[] } => {
        const attendees = known();
        const place = turnOf(now.current.utterances, id, attendees);
        const [first] = place;
        if (!first) return { place, voice: place };
        const key = speakerKey(first, attendees);
        const voice = now.current.utterances.filter(
          (each) => each.speaker === first.speaker && speakerKey(each, attendees) === key,
        );
        return { place, voice };
      },
      choose: async (meant: Meant, who: Somebody) => {
        const person = personOf(client, who);
        if (!person) return;
        const before = known();
        const id = await attendeeFor(client, meetingId, person);
        if (!before.has(id)) broughtIn.add(id);
        await assign(meant, { id, person });
      },
      chooseAttendee: async (meant: Meant, id: string) => {
        const attendee = known().get(id);
        const person = attendee && personOf(client, attendee);
        if (person) await assign(meant, { id, person });
      },
      /** This is somebody else, and nobody knows who. */
      release: (meant: Meant) => assign(meant),
    };
  }, [client, meetingId, change]);
}

const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const idsOf = ({ kind, id, name }: VoicePerson) => {
  if (kind === "member") return { actorId: id };
  return kind === "contact" ? { contactId: id } : { name };
};
