import { AddTask } from "./add-task";
import { RecordTable } from "./record-table";
import { searchOf, useTasks } from "./use-tasks";

/** What there is to do in a project, and how far it has got. */
export function ProjectTasks({ projectId }: { projectId: string }) {
  const { tasks, add } = useTasks({ projectId });
  const done = tasks.filter(({ data }) => data.status === "done").length;
  return (
    <section aria-label="Tasks" className="grid gap-2 text-sm">
      <header className="flex items-center gap-3">
        <h2 className="font-medium">Tasks</h2>
        {tasks.length > 0 && (
          <>
            <progress value={done} max={tasks.length} aria-label="Done" className="h-1.5 w-24" />
            <span className="text-muted-foreground">
              {done} of {tasks.length} done
            </span>
          </>
        )}
        <a href={`#/tasks${searchOf({ project: projectId })}`} className="ml-auto hover:underline">
          Open as board
        </a>
      </header>
      <AddTask onAdd={add} />
      {tasks.length > 0 && (
        <RecordTable
          type="task"
          entities={tasks}
          columns={["status", "assigneeId", "dueOn"]}
          search={searchOf({ view: "table", project: projectId })}
        />
      )}
    </section>
  );
}
