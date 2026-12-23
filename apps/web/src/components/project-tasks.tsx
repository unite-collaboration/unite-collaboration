import { Progress } from "@/components/ui/progress";
import { searchOf, useTasks } from "@/hooks/use-tasks";
import { t } from "@/lib/i18n";
import { AddTask } from "./add-task";
import { LinkButton } from "./link-button";
import { RecordTable } from "./record-table";
import { Section } from "./section";

/** What there is to do in a project, and how far it has got. */
export function ProjectTasks({ projectId }: { projectId: string }) {
  const { tasks, add } = useTasks({ projectId });
  const done = tasks.filter(({ data }) => data.status === "done").length;
  return (
    <Section
      title={t("Tasks")}
      note={tasks.length > 0 && t("{done} of {all} done", { done, all: tasks.length })}
      action={
        <LinkButton variant="outline" size="sm" href={`#/tasks${searchOf({ project: projectId })}`}>
          {t("Open as board")}
        </LinkButton>
      }
    >
      {tasks.length > 0 && (
        <>
          <Progress value={(done / tasks.length) * 100} aria-label={t("Done")} />
          <RecordTable
            type="task"
            entities={tasks}
            columns={["status", "assigneeId", "dueOn"]}
            search={searchOf({ project: projectId })}
          />
        </>
      )}
      <AddTask onAdd={add} />
    </Section>
  );
}
