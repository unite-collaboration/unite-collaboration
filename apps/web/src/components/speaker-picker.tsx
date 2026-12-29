import type { Utterance } from "@unite/contracts";
import { CircleHelpIcon, UserXIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import type { Participant } from "@/hooks/use-attendees";
import type { useSpeakers } from "@/hooks/use-speakers";
import { t } from "@/lib/i18n";
import { type Speaker, tellingOf } from "@/lib/speakers";
import { ParticipantFace } from "./participant-face";
import { PeopleCommand } from "./people-command";

export type Speakers = ReturnType<typeof useSpeakers>;

interface SpeakerProps {
  speakers: Speakers;
  attendees: readonly Participant[];
}

/** One person above the transcript, or a voice that still needs a name. */
export function SpeakerButton(props: SpeakerProps & { speaker: Speaker }) {
  const { speaker, speakers, attendees } = props;
  const who = attendees.find(({ id }) => id === speaker.attendeeId);
  return (
    <SpeakerPicker
      speakers={speakers}
      attendees={attendees}
      who={who}
      voice={speaker.said}
      trigger={<Button variant="outline" size="sm" className="max-w-56" />}
    >
      {who ? (
        <ParticipantFace who={who} />
      ) : (
        <CircleHelpIcon
          data-icon="inline-start"
          aria-label={t("Who is that?")}
          className="text-tone-amber"
        />
      )}
      <span className="truncate">{who?.name ?? (speaker.label || t("Unknown"))}</span>
    </SpeakerPicker>
  );
}

interface LineSpeakerProps extends SpeakerProps {
  utterance: Utterance;
  who: Participant | undefined;
}

/** The name above what somebody said, where a voice can be corrected, or only this place. */
export function LineSpeaker({ utterance, who, speakers, attendees }: LineSpeakerProps) {
  // A long meeting has hundreds of them, and hardly any is ever opened.
  const [said, setSaid] = useState<ReturnType<Speakers["around"]>>();
  const look = {
    variant: "ghost",
    size: "xs",
    className: "-ml-2.5 max-w-full self-start text-sm",
  } as const;
  const shown = (
    <>
      {who && <ParticipantFace who={who} />}
      <span className="truncate">{who?.name ?? (utterance.speaker || t("Unknown"))}</span>
    </>
  );
  const open = () => setSaid(speakers.around(utterance));
  if (!said) {
    return (
      <Button {...look} aria-haspopup="dialog" onClick={open}>
        {shown}
      </Button>
    );
  }
  return (
    <SpeakerPicker
      speakers={speakers}
      attendees={attendees}
      who={who}
      {...said}
      isOpenAtFirst
      onOpen={open}
      trigger={<Button {...look} />}
    >
      {shown}
    </SpeakerPicker>
  );
}

interface SpeakerPickerProps extends SpeakerProps {
  who: Participant | undefined;
  /** Everything it is about. */
  voice: Utterance[];
  /** Only a part of it, if that can be meant as well. */
  place?: Utterance[];
  isOpenAtFirst?: boolean;
  onOpen?: () => void;
  trigger: ReactElement;
  children: ReactNode;
}

function SpeakerPicker(props: SpeakerPickerProps) {
  const { speakers, attendees, who, voice, place, isOpenAtFirst, onOpen, trigger, children } =
    props;
  const [isOpen, setIsOpen] = useState(isOpenAtFirst ?? false);
  const [isPlace, setIsPlace] = useState(false);
  const switchId = useId();
  const meant = { said: isPlace && place ? place : voice, isPlace };
  const telling = tellingOf(meant.said);
  const taken = new Set(attendees.flatMap(({ actorId, contactId }) => [actorId, contactId]));
  const done = (work: Promise<unknown>) => {
    void work;
    setIsOpen(false);
  };
  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          setIsPlace(false);
          onOpen?.();
        }
        setIsOpen(open);
      }}
    >
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={t("Who is that?")}
        className="max-h-(--available-height) gap-0 overflow-hidden p-0 *:shrink-0 *:data-[slot=command]:min-h-0 *:data-[slot=command]:shrink"
      >
        {telling && (
          <p className="line-clamp-2 px-4 pt-3 pb-1 text-muted-foreground text-xs">
            {t("“{words}”", { words: telling })}
          </p>
        )}
        <PeopleCommand
          taken={taken}
          attendees={attendees}
          chosenId={who?.id}
          onChooseAttendee={(id) => done(speakers.chooseAttendee(meant, id))}
          onChoose={(somebody) => done(speakers.choose(meant, somebody))}
          nameLabel={(name) => t("Call them “{name}”", { name })}
        />
        {place && place.length < voice.length && (
          <div className="flex min-h-11 items-center justify-between gap-2 border-t px-4 sm:min-h-9">
            <label htmlFor={switchId}>{t("Only here")}</label>
            <Switch id={switchId} size="sm" checked={isPlace} onCheckedChange={setIsPlace} />
          </div>
        )}
        {who && (
          <div className="border-t p-1">
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() => done(speakers.release(meant))}
            >
              <UserXIcon data-icon="inline-start" />
              <span className="truncate">{t("This is not {name}", { name: who.name })}</span>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
