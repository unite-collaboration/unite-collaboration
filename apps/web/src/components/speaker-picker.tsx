import { CircleHelpIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Participant } from "@/hooks/use-attendees";
import { useSpeaker } from "@/hooks/use-speaker";
import type { UtteranceChange } from "@/hooks/use-transcript";
import { t } from "@/lib/i18n";
import { ParticipantFace } from "./participant-face";
import { PeopleCommand } from "./people-command";

interface SpeakerPickerProps {
  meetingId: string;
  /** What the recording calls them. */
  speaker: string;
  name: string;
  /** The attendee they are, if somebody has said so. */
  attendeeId: string | undefined;
  attendees: readonly Participant[];
  onChange: (changes: UtteranceChange) => void;
}

/** Says once who somebody is, for everything they said. The app then also recognizes their voice. */
export function SpeakerPicker(props: SpeakerPickerProps) {
  const { meetingId, speaker, name, attendeeId, attendees, onChange } = props;
  const [isOpen, setIsOpen] = useState(false);
  const { taken, choose, chooseAttendee, learns } = useSpeaker(meetingId, speaker, onChange);
  const who = attendees.find(({ id }) => id === attendeeId);
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="max-w-56" />}>
        {who ? (
          <ParticipantFace who={who} />
        ) : (
          <CircleHelpIcon
            data-icon="inline-start"
            aria-label={t("Not one of the attendees yet")}
            className="text-tone-amber"
          />
        )}
        <span className="truncate">{name}</span>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={t("Who is that?")} className="p-0">
        <PeopleCommand
          taken={taken}
          attendees={attendees}
          chosenId={attendeeId}
          onChooseAttendee={(id) => {
            chooseAttendee(id);
            setIsOpen(false);
          }}
          onChoose={(who) => {
            void choose(who);
            setIsOpen(false);
          }}
          nameLabel={(name) => t("Call them “{name}”", { name })}
        >
          <p className="border-t px-3 py-2 text-muted-foreground text-xs">
            {learns
              ? t("Applies to everything they said. This device recognizes the voice next time.")
              : t("Applies to everything they said.")}
          </p>
        </PeopleCommand>
      </PopoverContent>
    </Popover>
  );
}
