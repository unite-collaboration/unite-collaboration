import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { type DragEvent, type FormEvent, useCallback, useState } from "react";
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

export function Board() {
  const client = useSync();
  const [openId, setOpenId] = useState<string>();
  const close = useCallback(() => setOpenId(undefined), []);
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
            onOpen={setOpenId}
          />
        ))}
      </main>
      {open?.type === "task" && (
        <TaskPanel key={open.id} task={open as LocalEntity<"task">} onClose={close} />
      )}
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  tasks: LocalEntity<"task">[];
  onOpen: (id: string) => void;
}

function Column({ status, tasks, onOpen }: ColumnProps) {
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
      className="flex flex-col gap-2 rounded-lg bg-neutral-100 p-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={drop}
    >
      <h2 className="px-1 font-medium text-sm">
        {columnNames[status]} <span className="text-neutral-500">{tasks.length}</span>
      </h2>
      {tasks.map((task) => (
        <Card key={task.id} task={task} onOpen={onOpen} />
      ))}
      <form onSubmit={add}>
        <input
          name="title"
          aria-label={`Add to ${columnNames[status]}`}
          placeholder="Add a task"
          maxLength={500}
          className="field w-full"
        />
      </form>
    </section>
  );
}

function Card({ task, onOpen }: { task: LocalEntity<"task">; onOpen: (id: string) => void }) {
  const { actors } = useSync();
  const visitors = useVisitors(task.id);
  const [first] = visitors;
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)}
      onClick={() => onOpen(task.id)}
      className="grid gap-1 rounded-md border border-neutral-200 bg-white p-2 text-left text-sm"
      style={first && { outline: `2px solid ${colorOf(actors, first.actor.id)}` }}
    >
      <span className="break-words">{task.data.title}</span>
      {visitors.map(({ sessionId, actor, editing }) => (
        <span key={sessionId}>
          <Badge actor={actor} editing={editing} />
        </span>
      ))}
    </button>
  );
}
