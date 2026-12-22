import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { type DragEvent, type FormEvent, memo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Fields } from "./field";
import { describeValue, fieldOf } from "./fields";
import { hrefOf } from "./links";
import { Live, useOutline, Visitors } from "./presence";
import { About } from "./record-page";
import { useClient, useEntity, useList, useViewing } from "./use-sync";

const columnNames: Record<TaskStatus, string> = {
  inbox: "Inbox",
  next: "Next",
  waiting: "Waiting",
  someday: "Someday",
  done: "Done",
};

export function Board({ openId }: { openId: string | undefined }) {
  const open = useEntity(openId, "task");
  const tasks = useList("task").toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));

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
      {open && <TaskPanel key={open.id} task={open} />}
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  tasks: LocalEntity<"task">[];
}

function Column({ status, tasks }: ColumnProps) {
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

const Card = memo(function Card({ task }: { task: LocalEntity<"task"> }) {
  const client = useClient();
  const { id, data } = task;
  const style = useOutline(id);
  const details = ["dueOn", "assigneeId", "projectId"].flatMap((name) => {
    const text = describeValue(client, fieldOf("task", name), data[name as keyof typeof data]);
    return text ? [{ name, text }] : [];
  });
  return (
    <a
      href={hrefOf(task)}
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/plain", id)}
      className="grid gap-1 rounded-xl bg-card p-3 text-left text-sm ring-1 ring-foreground/10"
      style={style}
    >
      <span className="break-words">
        <Live id={id} field="title">
          {data.title}
        </Live>
      </span>
      <span className="flex flex-wrap gap-x-3 text-muted-foreground text-xs empty:hidden">
        {details.map(({ name, text }) => (
          <Live key={name} id={id} field={name}>
            {text}
          </Live>
        ))}
      </span>
      <span className="flex flex-wrap gap-1 empty:hidden">
        <Visitors id={id} />
      </span>
    </a>
  );
});

function TaskPanel({ task }: { task: LocalEntity<"task"> }) {
  useViewing(task);
  return (
    <aside aria-label="Task" className="grid w-full content-start gap-4 border-l p-4 md:w-96">
      <Button
        variant="ghost"
        size="sm"
        className="justify-self-end"
        render={<a href="#/tasks">Close</a>}
        nativeButton={false}
      />
      <Fields entity={task} />
      <About entity={task} />
    </aside>
  );
}
