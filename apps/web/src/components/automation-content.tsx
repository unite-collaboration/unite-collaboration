import { nextStartOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PlugIcon } from "lucide-react";
import { useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRunsOf } from "@/hooks/use-automations";
import type { Draft } from "@/hooks/use-comments";
import { useActors } from "@/hooks/use-sync";
import { dayOf, useNow } from "@/hooks/use-today";
import { useOwnAgent } from "@/lib/agent";
import { type Automation, belongsToOther, isMine, stateOfRun } from "@/lib/automations";
import { describeDay, timeOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { describeOccasion } from "@/lib/schedule";
import { BodyEditor } from "./body-editor";
import { LinkButton } from "./link-button";
import { RunCard } from "./run-card";
import { Section } from "./section";
import { PersonOf } from "./value";

/** Without a Claude nothing happens, and nobody should find that out by what is missing. */
export function ClaudeMissing() {
  const agent = useOwnAgent();
  if (agent) return null;
  return (
    <Alert>
      <PlugIcon />
      <AlertTitle>{t("Your Claude is not connected")}</AlertTitle>
      <AlertDescription>{t("Until then, nothing of yours starts.")}</AlertDescription>
      <AlertAction>
        <LinkButton size="sm" href="/settings/claude">
          {t("Connect")}
        </LinkButton>
      </AlertAction>
    </Alert>
  );
}

interface AutomationContentProps {
  automation: Automation;
  draft?: Draft | undefined;
  onComment: (draft: Draft) => void;
}

const SHOWN = 5;

/** What waits for an answer first, then what Claude has to do, and below what it has done so far. */
export function AutomationContent({ automation, draft, onComment }: AutomationContentProps) {
  const actors = useActors();
  const [isAll, setIsAll] = useState(false);
  const runs = useRunsOf(automation.id);
  const isOpen = (state: string) => state === "asks" || state === "running";
  const open = runs.filter((run) => isMine(actors, run) && isOpen(stateOfRun(run)));
  const others = runs.filter((run) => !open.includes(run));
  return (
    <>
      <div className="flex flex-col gap-4">
        <When automation={automation} />
        <ClaudeMissing />
        {open.map((run) => (
          <RunCard key={run.id} run={run} />
        ))}
      </div>
      <section aria-label={t("Instructions")}>
        <BodyEditor
          entity={automation as LocalEntity}
          type="automation"
          draft={draft}
          onComment={onComment}
          isReadOnly={belongsToOther(actors, automation as LocalEntity)}
        />
      </section>
      {others.length > 0 && (
        <Section title={t("So far")}>
          <ul className="flex flex-col gap-2">
            {others.slice(0, isAll ? undefined : SHOWN).map((run) => (
              <li key={run.id}>
                <RunCard run={run} />
              </li>
            ))}
          </ul>
          {!isAll && others.length > SHOWN && (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setIsAll(true)}>
              {t("Show more ({n})", { n: others.length - SHOWN })}
            </Button>
          )}
        </Section>
      )}
    </>
  );
}

/** When it is for, and when it will be next. */
function When({ automation }: { automation: Automation }) {
  const actors = useActors();
  const { time, today } = useNow();
  const { data, createdBy } = automation;
  const next =
    data.occasion === "schedule" && data.startsItself
      ? nextStartOf(data, new Date(time))
      : undefined;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
      <span className="text-foreground">{describeOccasion(data)}</span>
      {data.occasion === "schedule" && !data.startsItself && <span>{t("Paused")}</span>}
      {next && (
        <span>
          {t("Next: {day}, {time}", { day: describeDay(dayOf(next), today), time: timeOf(next) })}
        </span>
      )}
      {belongsToOther(actors, automation as LocalEntity) && (
        <span className="inline-flex items-center gap-1.5">
          <PersonOf id={createdBy} /> {t("can change it")}
        </span>
      )}
    </p>
  );
}
