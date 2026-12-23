import { type TaskTime, taskTimes, timeOfTask } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CircleCheckIcon } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { t } from "@/lib/i18n";
import { Nothing } from "./nothing";
import { RecordTable } from "./record-table";
import { Section } from "./section";

const names: Record<TaskTime, string> = {
  today: t("Today and overdue"),
  soon: t("Next 7 days"),
  later: t("Later"),
  undated: t("Without a date"),
};

interface TasksByDateProps {
  /** In the order people gave them. */
  tasks: readonly LocalEntity<"task">[];
  search: string;
}

/** What is to be done when. Nobody plans that by hand: a task gets here by itself once its day comes. */
export function TasksByDate({ tasks, search }: TasksByDateProps) {
  const today = useToday();
  const open = tasks
    .filter(({ data }) => data.status !== "done")
    .toSorted((a, b) => (a.data.dueOn ?? "").localeCompare(b.data.dueOn ?? ""));
  if (!open.length) return <Nothing icon={CircleCheckIcon} title={t("Nothing to do here")} />;
  return (
    <div className="flex flex-col gap-8">
      {taskTimes.map((time) => {
        const inside = open.filter(({ data }) => timeOfTask(data, today) === time);
        return (
          inside.length > 0 && (
            <Section key={time} title={names[time]} note={inside.length}>
              <RecordTable
                type="task"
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
