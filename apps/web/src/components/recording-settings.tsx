import { ContactIcon, Trash2Icon, UserIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import { useKnownVoices } from "@/hooks/use-known-voices";
import { useRecorder } from "@/hooks/use-recorder";
import { useActors } from "@/hooks/use-sync";
import { day } from "@/lib/devices";
import { hotkeyOf, nameOfHotkey } from "@/lib/hotkeys";
import { t } from "@/lib/i18n";
import { askRecorder, type Hotkey, type VoicePerson } from "@/lib/recorder";
import { Person } from "./presence";
import { LoadModel, OpenSettings } from "./recording";
import { SettingsCard } from "./settings-card";

/** What the app needs to understand speech. All of it is only on this device. */
export function RecordingSettings() {
  const state = useRecorder();
  if (!state) {
    return (
      <SettingsCard
        title={t("Recording")}
        description={t("This device cannot turn speech into text.")}
      >
        {null}
      </SettingsCard>
    );
  }
  return (
    <>
      <SettingsCard
        title={t("Speech model")}
        description={t("Understands 25 languages on this device. Nothing is sent anywhere.")}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p role="status">{nameOfModel[state.model.state]}</p>
          <LoadModel />
        </div>
      </SettingsCard>
      <Voices />
      {state.dictation && <DictationSettings {...state.dictation} />}
    </>
  );
}

const nameOfModel = {
  ready: t("Ready"),
  loading: t("Loading. You can record already."),
  waiting: t("Loads with Wi-Fi, about 800 MB."),
  failed: t("Could not be loaded."),
  unsupported: "",
};

function Voices() {
  const { known, turn, forget } = useKnownVoices();
  if (!known) return null;
  return (
    <SettingsCard
      title={t("Voices")}
      description={t("Whoever you name in a transcript is recognized next time.")}
    >
      <FieldGroup>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="voices">{t("Recognize voices")}</FieldLabel>
            <FieldDescription>
              {t("Ask people first. Turning it off deletes all voices from this device.")}
            </FieldDescription>
          </FieldContent>
          <Switch id="voices" checked={known.isOn} onCheckedChange={turn} />
        </Field>
      </FieldGroup>
      {known.voices.length > 0 && (
        <ItemGroup>
          {known.voices.map(({ person, lastHeard }) => (
            <Item
              key={`${person.kind}:${person.id || person.name}`}
              role="listitem"
              size="xs"
              className="px-0"
            >
              <ItemMedia>
                <Face person={person} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{person.name}</ItemTitle>
                <ItemDescription>
                  {t("Named on {day}", { day: day(new Date(lastHeard).toISOString()) })}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("Forget the voice of {name}", { name: person.name })}
                  title={t("Forget the voice of {name}", { name: person.name })}
                  onClick={() => forget(person)}
                >
                  <Trash2Icon />
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </SettingsCard>
  );
}

function Face({ person }: { person: VoicePerson }) {
  const actor = useActors().find(({ id }) => id === person.id);
  if (actor) return <Person actor={actor} size="default" />;
  const Icon = person.kind === "contact" ? ContactIcon : UserIcon;
  return <Icon aria-hidden="true" className="size-4 text-muted-foreground" />;
}

interface DictationSettingsProps {
  isOn: boolean;
  hotkey: Hotkey;
  isAllowed: boolean;
}

function DictationSettings({ isOn, hotkey, isAllowed }: DictationSettingsProps) {
  return (
    <SettingsCard
      title={t("Dictation")}
      description={t("Speak instead of typing, in every app on this Mac.")}
    >
      <FieldGroup>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="dictation">{t("Dictate with a shortcut")}</FieldLabel>
            <FieldDescription>
              {t("Press once to begin and once to end, or hold it while you speak.")}
            </FieldDescription>
          </FieldContent>
          <Switch
            id="dictation"
            checked={isOn}
            onCheckedChange={(next) => void askRecorder("dictation", { isOn: next })}
          />
        </Field>
        {isOn && <HotkeyField hotkey={hotkey} />}
        {isOn && !isAllowed && (
          <Field orientation="horizontal">
            <FieldContent>
              <FieldDescription>
                {t("Without permission to type, the text is only in the clipboard.")}
              </FieldDescription>
            </FieldContent>
            <OpenSettings about="typing" />
          </Field>
        )}
      </FieldGroup>
    </SettingsCard>
  );
}

/** Waits for the keys somebody presses. */
function HotkeyField({ hotkey }: { hotkey: Hotkey }) {
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState("");

  async function change(next: Hotkey) {
    setIsAsking(false);
    const works = await askRecorder("dictation", { hotkey: next });
    setProblem(works ? "" : t("Another app uses this shortcut already."));
  }

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor="hotkey">{t("Shortcut")}</FieldLabel>
        <FieldDescription role="status">
          {problem || (isAsking && t("Together with ⌃, ⌥ or ⌘. Esc cancels."))}
        </FieldDescription>
      </FieldContent>
      <Button
        id="hotkey"
        variant="outline"
        size="sm"
        onClick={() => {
          setProblem("");
          setIsAsking(true);
        }}
        onBlur={() => setIsAsking(false)}
        onKeyDown={(event) => {
          if (!isAsking || event.key === "Tab") return;
          event.preventDefault();
          event.stopPropagation();
          if (event.key === "Escape") return setIsAsking(false);
          const next = hotkeyOf(event);
          if (next) void change(next);
        }}
      >
        {isAsking ? t("Press the keys…") : nameOfHotkey(hotkey)}
      </Button>
    </Field>
  );
}
