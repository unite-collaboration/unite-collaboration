import { useMemo } from "react";
import type { Somebody } from "@/components/people-command";
import { askRecorder, canRecord, type VoicePerson } from "@/lib/recorder";
import { attendeeFor, personOf } from "./use-recording";
import { useClient, useList } from "./use-sync";
import type { UtteranceChange } from "./use-transcript";

/** Says who somebody in a transcript is, and lets the app learn their voice, if it has heard it. */
export function useSpeaker(
  meetingId: string,
  speaker: string,
  onChange: (changes: UtteranceChange) => void,
) {
  const client = useClient();
  const all = useList("attendee");
  const attendees = useMemo(
    () => all.filter(({ data }) => data.meetingId === meetingId),
    [all, meetingId],
  );
  const learn = (person: VoicePerson | undefined, label?: string) =>
    void askRecorder("learn", {
      meetingId,
      speaker,
      ...(person && { person }),
      ...(label && { label }),
    });

  return {
    /** Whoever takes part already is on top of the list. */
    taken: new Set(attendees.flatMap(({ data }) => [data.actorId, data.contactId])),
    learns: canRecord(),
    chooseAttendee: (id: string) => {
      const attendee = attendees.find((each) => each.id === id);
      onChange({ attendeeId: id });
      learn(attendee && personOf(client, attendee.data));
    },
    choose: async (who: Somebody) => {
      const person = personOf(client, who);
      if (!person) return;
      if (person.kind === "name") {
        // Whoever is only a name need not become an attendee.
        onChange({ speaker: person.name, attendeeId: null });
        return learn(person, person.name);
      }
      onChange({ attendeeId: await attendeeFor(client, meetingId, person) });
      learn(person);
    },
  };
}
