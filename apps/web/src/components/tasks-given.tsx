import { displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { HandHelpingIcon } from "lucide-react";
import { useActors } from "@/hooks/use-sync";
import { language, t } from "@/lib/i18n";
import { Nothing } from "./nothing";
import { RecordTable } from "./record-table";
import { Section } from "./section";

interface TasksGivenProps {
  /** Those this person made and somebody else does. */
  tasks: readonly LocalEntity<"task">[];
  search: string;
}

/** What somebody gave to others and is not done yet, by whom they gave it to. */
export function TasksGiven({ tasks, search }: TasksGivenProps) {
  const actors = useActors();
  const open = tasks
    .filter(({ data }) => data.status !== "done")
    .toSorted((a, b) => (a.data.dueOn ?? "~").localeCompare(b.data.dueOn ?? "~"));
  if (!open.length) {
    return (
      <Nothing icon={HandHelpingIcon} title={t("Nothing is with others")}>
        {t("Tasks you made for somebody else are here until they are done.")}
      </Nothing>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {actors.map((actor) => {
        const inside = open.filter(({ data }) => data.assigneeId === actor.id);
        return (
          inside.length > 0 && (
            <Section
              key={actor.id}
              title={displayName(actor, actors, language)}
              note={inside.length}
            >
              <RecordTable
                type="task"
                columns={["status", "dueOn", "projectId"]}
                entities={inside as readonly LocalEntity[]}
                search={search}
              />
            </Section>
          )
        );
      })}
    </div>
  );
}
