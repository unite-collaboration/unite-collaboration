import { describeTime, displayName, type SharedVoices, type VoiceOwner } from "@unite/contracts";
import { ContactIcon, EllipsisIcon, Trash2Icon, UserIcon, UserXIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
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
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useKnownVoices } from "@/hooks/use-known-voices";
import { useActors } from "@/hooks/use-sync";
import { day } from "@/lib/devices";
import { language, n, t } from "@/lib/i18n";
import type { VoicePerson } from "@/lib/recorder";
import { refuseVoice } from "@/lib/shared-voices";
import { strengthOf } from "@/lib/voices";
import { Person } from "./presence";
import { SettingsCard } from "./settings-card";

/** Says so if the server did not do it. */
const attempt = (work: Promise<unknown>) =>
  void work.catch((error: Error) => toast.add({ title: error.message }));

/** Whose voices are recognized, how well, and who does not want it. */
export function Voices() {
  const { shared, known, nameOf, turn, forget } = useKnownVoices();
  if (!known) return null;
  return (
    <SettingsCard
      title={t("Voices")}
      description={t(
        "Whoever one of you names in a transcript is recognized by all of you next time.",
      )}
    >
      <FieldGroup>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="voices">{t("Recognize voices")}</FieldLabel>
            <FieldDescription>
              {t("Ask people first. Turning it off deletes all voices from this device.")}
            </FieldDescription>
          </FieldContent>
          <Switch
            id="voices"
            checked={known.isOn}
            onCheckedChange={(isOn) => attempt(turn(isOn))}
          />
        </Field>
      </FieldGroup>
      {known.voices.length > 0 && (
        <ItemGroup>
          {known.voices.map(({ person, lastHeard, seconds, meetings }) => {
            const name = nameOf(person);
            return (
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
                  <ItemTitle>{name}</ItemTitle>
                  <ItemDescription>
                    <NamedBy person={person} shared={shared} lastHeard={lastHeard} />
                  </ItemDescription>
                  {seconds !== undefined && meetings !== undefined && (
                    <Strength name={name} seconds={seconds} meetings={meetings} />
                  )}
                </ItemContent>
                <ItemActions>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("More about the voice of {name}", { name })}
                        />
                      }
                    >
                      <EllipsisIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-auto">
                      {shared && person.kind !== "name" && (
                        <DropdownMenuItem
                          onClick={() => attempt(refuseVoice(ownerOf(person), true))}
                        >
                          <UserXIcon />
                          {t("Never recognize again")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => attempt(forget(person))}
                      >
                        <Trash2Icon />
                        {shared && person.kind !== "name"
                          ? t("Delete the voice for everybody")
                          : t("Delete the voice")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      )}
      {known.isOn && shared && shared.refused.length > 0 && (
        <Refused refused={shared.refused} nameOf={nameOf} />
      )}
    </SettingsCard>
  );
}

const ownerOf = ({ kind, id }: VoicePerson): VoiceOwner => ({
  kind: kind === "member" ? "member" : "contact",
  id,
});

interface NamedByProps {
  person: VoicePerson;
  shared: SharedVoices | undefined;
  lastHeard: number;
}

/** Who has said last whose voice that is. */
function NamedBy({ person, shared, lastHeard }: NamedByProps) {
  const actors = useActors();
  const last = shared?.voices.findLast(({ person: { id } }) => id === person.id);
  const by = last && actors.find(({ id }) => id === last.namedById);
  const on = day(last?.namedAt ?? new Date(lastHeard).toISOString());
  if (!by) return t("Named on {day}", { day: on });
  return t("Named by {name} on {day}", { name: displayName(by, actors, language), day: on });
}

interface RefusedProps {
  refused: VoiceOwner[];
  nameOf: (person: VoicePerson) => string;
}

/** Only once there is somebody: who that is, people say at a voice, not in a list of everybody. */
function Refused({ refused, nameOf }: RefusedProps) {
  return (
    <FieldGroup>
      <FieldContent>
        <FieldTitle>{t("Excluded")}</FieldTitle>
        <FieldDescription>{t("They did not want to be recognized.")}</FieldDescription>
      </FieldContent>
      {refused.map((owner) => {
        const person = { ...owner, name: t("Somebody who is gone") };
        return (
          <Field key={owner.id} orientation="horizontal">
            <Face person={person} />
            <FieldContent>
              <FieldTitle>{nameOf(person)}</FieldTitle>
            </FieldContent>
            <Button variant="ghost" size="sm" onClick={() => attempt(refuseVoice(owner, false))}>
              {t("Allow again")}
            </Button>
          </Field>
        );
      })}
    </FieldGroup>
  );
}

interface StrengthProps {
  name: string;
  seconds: number;
  meetings: number;
}

/** An older app does not say how much it has heard. */
function Strength({ name, seconds, meetings }: StrengthProps) {
  const strength = strengthOf({ seconds, meetings });
  const words =
    strength < 0.4 ? t("Hardly known") : strength < 0.8 ? t("Well known") : t("Very well known");
  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <Progress
        value={Math.round(strength * 100)}
        aria-label={t("How well the voice of {name} is known", { name })}
        getAriaValueText={() => words}
        className="max-w-56 **:data-[slot=progress-track]:h-1.5"
      />
      <span className="text-muted-foreground text-xs">
        {words} · {n(meetings, "{n} meeting", "{n} meetings")} ·{" "}
        {t("{time} heard", { time: describeTime(seconds) })}
      </span>
    </div>
  );
}

function Face({ person }: { person: VoicePerson }) {
  const actor = useActors().find(({ id }) => id === person.id);
  if (actor) return <Person actor={actor} size="default" />;
  const Icon = person.kind === "contact" ? ContactIcon : UserIcon;
  return <Icon aria-hidden="true" className="size-4 text-muted-foreground" />;
}
