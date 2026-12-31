import { automationTypes, type EntityData, type EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { SparklesIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { useOffers, useQuestion, useRunsAbout, useStart } from "@/hooks/use-automations";
import { useActors } from "@/hooks/use-sync";
import { type Automation, isMine, stateOfRun } from "@/lib/automations";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { describeOccasion } from "@/lib/schedule";
import { RunCard } from "./run-card";
import { Sideways } from "./sideways";

const canHave = (type: EntityType) => (automationTypes as readonly string[]).includes(type);

/** Below the title of every record: what the agent can do with it, what it is doing, and what it wants to know. */
export function RecordAutomations({ entity }: { entity: LocalEntity }) {
  return canHave(entity.type) ? <Automations entity={entity} /> : null;
}

function Automations({ entity }: { entity: LocalEntity }) {
  const start = useStart();
  const actors = useActors();
  const runs = useRunsAbout(entity.id);
  const busy = new Set(
    runs
      .filter((run) => isMine(actors, run) && ["running", "asks"].includes(stateOfRun(run)))
      .map(({ data }) => data.automationId),
  );
  // What the agent has asked is for people to decide.
  const isQuestion = useQuestion(entity.id)?.request?.needsYou;
  const offers = useOffers(entity).filter(({ id }) => !busy.has(id) && !isQuestion);
  if (!offers.length && !runs.length) return null;
  return (
    <section aria-label={t("Automations")} className="flex flex-col gap-3">
      {offers.length > 0 && (
        <Sideways>
          <ul className="flex w-max gap-1.5">
            {offers.map((automation) => (
              <li key={automation.id}>
                <Button
                  variant="outline"
                  size="sm"
                  title={describeOccasion(automation.data)}
                  onClick={() => void start(automation.id, entity.id)}
                >
                  <SparklesIcon data-icon="inline-start" />
                  {titleOf(automation)}
                </Button>
              </li>
            ))}
          </ul>
        </Sideways>
      )}
      {runs.map((run) => (
        <RunCard key={run.id} run={run} isAtRecord />
      ))}
    </section>
  );
}

/** Before what has begun already, nothing starts by itself any more. */
const isAhead = (startsAt: string | null) => !!startsAt && Date.parse(startsAt) > Date.now();

/** In the form of something new. What starts by itself anyway does not have to be chosen. */
export function useOffersForNew(type: EntityType, data: EntityData) {
  const actors = useActors();
  const offers = useOffers({ type, data });
  const willStart = (automation: Automation) =>
    isMine(actors, automation) &&
    automation.data.startsItself &&
    (automation.data.occasion === "on_create" ||
      // Without a time, nobody knows when an hour before is.
      (automation.data.occasion === "before_meeting" &&
        "startsAt" in data &&
        isAhead(data.startsAt)));
  return {
    toChoose: offers.filter(
      (each) =>
        !willStart(each) && ["click", "on_create", "before_meeting"].includes(each.data.occasion),
    ),
    coming: offers.filter(willStart),
  };
}

interface OffersForNewProps extends ReturnType<typeof useOffersForNew> {
  chosen: readonly string[];
  onChoose: (id: string, isChosen: boolean) => void;
}

export function OffersForNew({ toChoose, coming, chosen, onChoose }: OffersForNewProps) {
  const id = useId();
  if (!toChoose.length && !coming.length) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{t("Automations")}</legend>
      {coming.map((automation) => (
        <p key={automation.id} className="flex items-center gap-2 text-muted-foreground text-sm">
          <SparklesIcon aria-hidden="true" className="size-4 shrink-0" />
          {titleOf(automation)} · {t("starts automatically")}
        </p>
      ))}
      {toChoose.map((automation) => (
        <Field key={automation.id} orientation="horizontal">
          <Checkbox
            id={id + automation.id}
            checked={chosen.includes(automation.id)}
            onCheckedChange={(next) => onChoose(automation.id, next === true)}
          />
          <FieldLabel htmlFor={id + automation.id}>
            <SparklesIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            {titleOf(automation)}
          </FieldLabel>
        </Field>
      ))}
    </fieldset>
  );
}
