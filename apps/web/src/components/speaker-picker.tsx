import { CheckIcon, CircleHelpIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Participant } from "@/hooks/use-attendees";
import type { UtteranceChange } from "@/hooks/use-transcript";
import { t } from "@/lib/i18n";

interface SpeakerPickerProps {
  /** What the recording calls them. */
  speaker: string;
  name: string;
  isKnown: boolean;
  attendees: readonly Participant[];
  onChange: (changes: UtteranceChange) => void;
}

/** Says once who somebody is, for everything they said. */
export function SpeakerPicker({ speaker, name, isKnown, attendees, onChange }: SpeakerPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const choose = (changes: UtteranceChange) => {
    onChange(changes);
    setIsOpen(false);
  };
  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const called = String(new FormData(event.currentTarget).get("name")).trim();
    if (called) choose({ speaker: called, attendeeId: null });
  }
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="max-w-56" />}>
        {!isKnown && (
          <CircleHelpIcon
            data-icon="inline-start"
            aria-label={t("Not one of the attendees yet")}
            className="text-tone-amber"
          />
        )}
        <span className="truncate">{name}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-3 p-3">
        <p className="px-1 text-muted-foreground text-xs">
          {t("Who is that? It applies to everything they said.")}
        </p>
        {attendees.length > 0 && (
          <ul className="flex flex-col">
            {attendees.map((each) => (
              <li key={each.id}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between font-normal"
                  onClick={() => choose({ attendeeId: each.id })}
                >
                  <span className="truncate">{each.name}</span>
                  {isKnown && each.name === name && <CheckIcon data-icon="inline-end" />}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={rename} className="flex gap-2">
          <Input
            name="name"
            aria-label={t("Another name")}
            placeholder={t("Another name")}
            defaultValue={isKnown ? "" : speaker}
            maxLength={200}
            autoComplete="off"
          />
          <Button type="submit" variant="outline">
            {t("Save")}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
