import { searchOf, useTasks } from "@/hooks/use-tasks";
import { t } from "@/lib/i18n";
import { countDone } from "@/lib/subtasks";
import { AddTask } from "./add-task";
import { LinkButton } from "./link-button";
import { RecordTable } from "./record-table";
import { Section } from "./section";
import { TaskBar } from "./task-progress";

/** What there is to do in a project, and how far it has got. */
export function ProjectTasks({ projectId }: { projectId: string }) {
  const { tasks, add } = useTasks({ projectId });
  const done = countDone(tasks);
  return (
    <Section
      title={t("Tasks")}
      note={tasks.length > 0 && t("{done} of {all} done", { done, all: tasks.length })}
      action={
        <LinkButton variant="outline" size="sm" href={`/tasks${searchOf({ project: projectId })}`}>
          {t("Open as board")}
        </LinkButton>
      }
    >
      {tasks.length > 0 && (
        <>
          <TaskBar tasks={tasks} />
          <RecordTable
            type="task"
            entities={tasks}
            columns={["status", "assigneeId", "dueOn"]}
            isNarrow
            search={searchOf({ project: projectId })}
          />
        </>
      )}
      <AddTask onAdd={add} />
    </Section>
  );
}
