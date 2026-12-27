import type { LocalEntity } from "@unite/sync";
import { ListPlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useList } from "@/hooks/use-sync";
import { searchOf, useTasks } from "@/hooks/use-tasks";
import { t } from "@/lib/i18n";
import { countDone } from "@/lib/subtasks";
import { AddTask } from "./add-task";
import { CopyTasks } from "./copy-tasks";
import { LinkButton } from "./link-button";
import { RecordTable } from "./record-table";
import { Section } from "./section";
import { TaskBar } from "./task-progress";

/** What there is to do in a project, and how far it has got. */
export function ProjectTasks({ project }: { project: LocalEntity }) {
  const projectId = project.id;
  const [isCopying, setIsCopying] = useState(false);
  const hasOthers = useList("task").some(
    ({ data }) => data.projectId && data.projectId !== projectId,
  );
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
      <div className="flex flex-col items-start gap-2 *:[form]:w-full">
        <AddTask onAdd={add} />
        {/* Later on, it is in the menu. */}
        {tasks.length === 0 && hasOthers && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => setIsCopying(true)}
          >
            <ListPlusIcon data-icon="inline-start" />
            {t("Copy from another project")}
          </Button>
        )}
      </div>
      {isCopying && <CopyTasks project={project} onClose={() => setIsCopying(false)} />}
    </Section>
  );
}
