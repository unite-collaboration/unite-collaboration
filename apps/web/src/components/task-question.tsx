import type { LocalEntity } from "@unite/sync";
import { SparklesIcon } from "lucide-react";
import { useQuestion } from "@/hooks/use-automations";
import { useActors } from "@/hooks/use-sync";
import { isMine } from "@/lib/automations";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { Note } from "./note";

/** The agent has asked with this task. Whoever ticks it off should know what that sets off. */
export function TaskQuestion({ task }: { task: LocalEntity<"task"> }) {
  const actors = useActors();
  const run = useQuestion(task.id);
  if (!run?.request?.needsYou) return null;
  const { agentId } = run.request;
  const agent = actors.find(({ id }) => id === agentId)?.name ?? "";
  return (
    <Note icon={SparklesIcon} tone="blue">
      <a
        href={hrefOf({ type: "automation", id: run.data.automationId })}
        className="underline-offset-4 hover:underline"
      >
        {isMine(actors, run)
          ? t("{agent} goes on as soon as this is done, with what is written here.", { agent })
          : t("Only whoever {agent} has asked can answer this.", { agent })}
      </a>
    </Note>
  );
}
