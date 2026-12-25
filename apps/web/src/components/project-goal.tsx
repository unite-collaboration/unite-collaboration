import type { LocalEntity } from "@unite/sync";
import { useEntity } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { RecordIcon, RecordTitle } from "./record-badge";

/** The goal a project contributes to, with all of its words: they say best what the work is good for. */
export function ProjectGoal({ project }: { project: LocalEntity<"project"> }) {
  const goal = useEntity(project.data.goalId ?? "", "goal");
  if (!goal) return null;
  return (
    <p className="-mt-6 text-muted-foreground text-sm">
      {t("Contributes to")}{" "}
      <a
        href={hrefOf(goal)}
        data-record={goal.id}
        className="wrap-anywhere rounded-sm text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <RecordIcon entity={goal} className="mr-1 inline align-text-bottom" />
        <RecordTitle entity={goal} />
      </a>
    </p>
  );
}
