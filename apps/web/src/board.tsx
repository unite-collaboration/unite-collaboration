import { type Actor, type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { type DragEvent, type FormEvent, useCallback, useState } from "react";
import { Badge, colorOf, useVisitors } from "./presence";
import { SignIn } from "./sign-in";
import { TaskPanel } from "./task-panel";
import { useSync } from "./use-sync";

const columnNames: Record<TaskStatus, string> = {
  inbox: "Inbox",
  next: "Next",
  waiting: "Waiting",
  someday: "Someday",
  done: "Done",
};

export function Board({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const client = useSync();
  const [openId, setOpenId] = useState<string>();
  const close = useCallback(() => setOpenId(undefined), []);
  const open = openId ? client.get(openId) : undefined;
  const tasks = client.list("task").sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  if (client.status === "signed-out") {
    return (
      <SignIn
        onSignIn={(actor) => {
          onSignIn(actor);
          client.requestSync();
        }}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <Rejections />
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
    </div>
  );
}

function Header() {
  const { status, pendingCount, presence, actors } = useSync();
  const present = actors.filter(({ id }) => presence.some(({ actorId }) => actorId === id));
  return (
    <header className="flex flex-wrap items-center gap-3 border-neutral-200 border-b px-4 py-3">
      <h1 className="font-semibold">unite</h1>
      <div className="flex gap-1">
        {present.map((actor) => (
          <Badge key={actor.id} actor={actor} />
        ))}
      </div>
      <p role="status" className="ml-auto text-neutral-600 text-sm">
        {status === "online" ? "Online" : "Offline"}
        {pendingCount > 0 && `, ${pendingCount} to sync`}
      </p>
    </header>
  );
}

/** Work must never disappear silently, so refused changes stay here until dismissed. */
function Rejections() {
  const client = useSync();
  return client.rejected.map(({ mutation, reason }) => (
    <div key={mutation.id} role="alert" className="flex gap-3 bg-amber-100 px-4 py-2 text-sm">
      <p className="flex-1">
        A change could not be saved: {reason}
        {"data" in mutation && (
          <span className="block text-neutral-600">{Object.values(mutation.data).join(", ")}</span>
        )}
      </p>
      <button
        type="button"
        className="underline"
        onClick={() => void client.dismissRejected(mutation.id)}
      >
        Dismiss
      </button>
    </div>
  ));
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
  const visitors = useVisitors(task.id);
  const [first] = visitors;
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)}
      onClick={() => onOpen(task.id)}
      className="grid gap-1 rounded-md border border-neutral-200 bg-white p-2 text-left text-sm"
      style={first && { outline: `2px solid ${colorOf(first.actor.id)}` }}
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
