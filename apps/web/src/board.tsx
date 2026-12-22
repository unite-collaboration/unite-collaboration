import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { DragEvent, FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { hrefOf } from "./links";
import { Badge, colorOf, useVisitors } from "./presence";
import { TaskPanel } from "./task-panel";
import { useSync } from "./use-sync";

const columnNames: Record<TaskStatus, string> = {
  inbox: "Inbox",
  next: "Next",
  waiting: "Waiting",
  someday: "Someday",
  done: "Done",
};

export function Board({ openId }: { openId: string | undefined }) {
  const client = useSync();
  const open = openId ? client.get(openId) : undefined;
  const tasks = client.list("task").sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <main className="grid flex-1 auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto p-4">
        {taskStatuses.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={tasks.filter(({ data }) => data.status === status)}
          />
        ))}
      </main>
      {open?.type === "task" && <TaskPanel key={open.id} task={open as LocalEntity<"task">} />}
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  tasks: LocalEntity<"task">[];
}

function Column({ status, tasks }: ColumnProps) {
  const client = useSync();

  function drop(event: DragEvent) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    if (client.get(id)?.type === "task") void client.update("task", id, { status });
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title")).trim();
    if (title) void client.create("task", { title, status });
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
      {tasks.map((task) => (
        <Card key={task.id} task={task} />
      ))}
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

function Card({ task }: { task: LocalEntity<"task"> }) {
  const { actors } = useSync();
  const visitors = useVisitors(task.id);
  const [first] = visitors;
  return (
    <a
      href={hrefOf(task)}
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)}
      className="grid gap-1 rounded-xl bg-card p-3 text-left text-sm ring-1 ring-foreground/10"
      style={first && { outline: `2px solid ${colorOf(actors, first.actor.id)}` }}
    >
      <span className="break-words">{task.data.title}</span>
      {visitors.map(({ sessionId, actor, editing }) => (
        <span key={sessionId}>
          <Badge actor={actor} editing={editing} />
        </span>
      ))}
    </a>
  );
}
