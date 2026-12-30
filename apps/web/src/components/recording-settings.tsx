import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useRecorder } from "@/hooks/use-recorder";
import { globe, hotkeyOf, nameOfHotkey } from "@/lib/hotkeys";
import { t } from "@/lib/i18n";
import { askRecorder, type Hotkey } from "@/lib/recorder";
import { LoadModel, OpenSettings } from "./recording";
import { SettingsCard } from "./settings-card";
import { Voices } from "./voices";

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

interface DictationSettingsProps {
  isOn: boolean;
  hotkey: Hotkey;
  isAllowed: boolean;
  isByHand?: boolean;
}

function DictationSettings({ isOn, hotkey, isAllowed, isByHand }: DictationSettingsProps) {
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
              {isByHand && <HowToAllow />}
            </FieldContent>
            <OpenSettings about="typing" />
          </Field>
        )}
      </FieldGroup>
    </SettingsCard>
  );
}

/** The system neither asks nor lists the app by itself. The names are those of macOS. */
const HowToAllow = () => (
  <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground text-sm">
    <li>{t("Open the settings. If needed, choose “System & App Protection Override” there.")}</li>
    <li>{t("Press + and choose unite, under “Recently Requested” or with “Choose App…”.")}</li>
    <li>{t("Choose “Override System Protections”, not single apps, and allow it.")}</li>
  </ol>
);

/** Waits for the keys somebody presses. */
function HotkeyField({ hotkey }: { hotkey: Hotkey }) {
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const isGlobe = hotkey.code === globe.code;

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
          {problem ||
            (isAsking && t("Together with ⌃, ⌥ or ⌘. Esc cancels.")) ||
            (isGlobe && t("In the keyboard settings of the Mac, set the 🌐 key to “Do Nothing”."))}
        </FieldDescription>
      </FieldContent>
      {!isGlobe && (
        <Button variant="ghost" size="sm" onClick={() => void change(globe)}>
          {t("Use 🌐")}
        </Button>
      )}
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
