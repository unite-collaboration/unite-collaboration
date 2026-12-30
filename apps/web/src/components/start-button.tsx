import { PlayIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRunsOf, useStart } from "@/hooks/use-automations";
import { useActors, useClient } from "@/hooks/use-sync";
import { canStartAlone } from "@/lib/automation-templates";
import { type Automation, isMine, stateOfRun } from "@/lib/automations";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useChoice } from "./file-drop";

interface StartButtonProps {
  automation: Automation;
  variant?: "default" | "outline";
}

/** Gives it to one's own Claude, right now. One that is for files asks for one first. */
export function StartButton({ automation, variant = "default" }: StartButtonProps) {
  const client = useClient();
  const actors = useActors();
  const start = useStart();
  const { id, data } = automation;
  const isRunning = useRunsOf(id).some(
    (run) => run.data.aboutId === null && isMine(actors, run) && stateOfRun(run) === "running",
  );
  const isForFiles = data.recordType === "file";
  const choice = useChoice(async (files) => {
    for (const file of files) await start(id, await client.addFile(file));
  });
  if (!canStartAlone(data)) return null;
  return (
    <>
      <Button
        size="sm"
        variant={variant}
        disabled={isRunning}
        aria-label={
          isRunning
            ? t("{title} is running", { title: titleOf(automation) })
            : t("Start {title}", { title: titleOf(automation) })
        }
        onClick={() => (isForFiles ? choice.open() : void start(id))}
      >
        {isRunning ? (
          <Spinner data-icon="inline-start" aria-hidden="true" />
        ) : (
          <PlayIcon data-icon="inline-start" />
        )}
        {isRunning ? t("Running") : t("Start")}
      </Button>
      {choice.element}
    </>
  );
}
