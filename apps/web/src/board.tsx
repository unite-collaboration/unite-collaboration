import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { type DragEvent, type FormEvent, memo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fieldOf } from "./fields";
import { hrefOf } from "./links";
import { Live, useOutline, Visitors } from "./presence";
import { useClient } from "./use-sync";
import type { useTasks } from "./use-tasks";
import { Value } from "./value";

/** Cards per column, until somebody asks for more. */
const STEP = 50;

const columnNames: Record<TaskStatus, string> = {
  inbox: "Inbox",
  next: "Next",
  waiting: "Waiting",
  someday: "Someday",
  done: "Done",
};

type Tasks = ReturnType<typeof useTasks>;

export function Board({ tasks, add, search }: Tasks & { search: string }) {
  return (
    <div className="grid flex-1 auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto">
      {taskStatuses.map((status) => (
        <Column
          key={status}
          status={status}
          tasks={tasks.filter(({ data }) => data.status === status)}
          onAdd={(title) => void add(title, status)}
          search={search}
        />
      ))}
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  tasks: LocalEntity<"task">[];
  onAdd: (title: string) => void;
  search: string;
}

function Column({ status, tasks, onAdd, search }: ColumnProps) {
  const [count, setCount] = useState(STEP);
  const client = useClient();

  function drop(event: DragEvent) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    if (client.get(id)?.type === "task") void client.update("task", id, { status });
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title")).trim();
    if (title) onAdd(title);
    form.reset();
  }

  return (
    <section
      aria-label={columnNames[status]}
      className="flex flex-col gap-2 rounded-2xl bg-muted p-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={drop}
    >
      <h2 className="px-2 pt-1 font-medium text-sm">
        {columnNames[status]} <span className="text-muted-foreground">{tasks.length}</span>
      </h2>
      {tasks.slice(0, count).map((task) => (
        <Card key={task.id} task={task} search={search} />
      ))}
      {tasks.length > count && (
        <Button variant="ghost" size="sm" onClick={() => setCount(count + STEP)}>
          Show more ({tasks.length - count})
        </Button>
      )}
      <form onSubmit={add}>
        <Input
          name="title"
          aria-label={`Add to ${columnNames[status]}`}
          placeholder="Add a task"
          maxLength={500}
          className="bg-background"
        />
      </form>
    </section>
  );
}

const details = ["dueOn", "assigneeId", "projectId"].flatMap((name) => fieldOf("task", name) ?? []);

interface CardProps {
  task: LocalEntity<"task">;
  search: string;
}

const Card = memo(function Card({ task, search }: CardProps) {
  const { id, data } = task;
  return (
    <a
      href={hrefOf(task) + search}
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/plain", id)}
      className="grid gap-1 rounded-xl bg-card p-3 text-left text-sm ring-1 ring-foreground/10"
      style={useOutline(id)}
    >
      <span className="break-words">
        <Live id={id} field="title">
          {data.title}
        </Live>
      </span>
      <span className="flex flex-wrap gap-x-3 text-muted-foreground text-xs empty:hidden">
        {details.map((field) => (
          <Value key={field.name} entity={task} field={field} />
        ))}
      </span>
      <span className="flex flex-wrap gap-1 empty:hidden">
        <Visitors id={id} />
      </span>
    </a>
  );
});
