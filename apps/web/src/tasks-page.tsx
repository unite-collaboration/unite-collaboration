import type { LocalEntity } from "@unite/sync";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { AddTask } from "./add-task";
import { Board } from "./board";
import { ActorOptions, Fields, LinkOptions } from "./field";
import { About } from "./record-page";
import { RecordTable } from "./record-table";
import { useEntity, useViewing } from "./use-sync";
import { searchOf, type TaskView, useTasks, useTaskView } from "./use-tasks";

export function TasksPage() {
  const { current, filter, openId, search, change } = useTaskView();
  const { tasks, add } = useTasks(filter);
  const open = useEntity(openId, "task");

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <main className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <Filters current={current} onChange={change} />
        {current.view === "board" ? (
          <Board tasks={tasks} add={add} search={search} />
        ) : (
          <>
            <AddTask onAdd={add} />
            <RecordTable type="task" entities={tasks} search={search} />
          </>
        )}
      </main>
      {open && <TaskPanel key={open.id} task={open} search={search} />}
    </div>
  );
}

interface FiltersProps {
  current: TaskView;
  onChange: (changes: Partial<TaskView>) => void;
}

const views = ["board", "table"] as const;

function Filters({ current, onChange }: FiltersProps) {
  return (
    <search className="flex flex-wrap items-center gap-2 text-sm">
      <NativeSelect
        size="sm"
        aria-label="Who"
        value={current.who}
        onChange={(event) => onChange({ who: event.target.value })}
      >
        <NativeSelectOption value="">Everyone</NativeSelectOption>
        <NativeSelectOption value="me">My tasks</NativeSelectOption>
        <NativeSelectOption value="nobody">Nobody yet</NativeSelectOption>
        <ActorOptions />
      </NativeSelect>
      <NativeSelect
        size="sm"
        aria-label="When"
        value={current.when}
        onChange={(event) => onChange({ when: event.target.value as TaskView["when"] })}
      >
        <NativeSelectOption value="">Any time</NativeSelectOption>
        <NativeSelectOption value="today">Today</NativeSelectOption>
        <NativeSelectOption value="week">Next 7 days</NativeSelectOption>
      </NativeSelect>
      <NativeSelect
        size="sm"
        aria-label="In project"
        className="max-w-60"
        value={current.project}
        onChange={(event) => onChange({ project: event.target.value })}
      >
        <NativeSelectOption value="">All projects</NativeSelectOption>
        <LinkOptions types={["project"]} />
      </NativeSelect>
      {searchOf({ ...current, view: "board" }) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange({ who: "", when: "", project: "" })}
        >
          Clear
        </Button>
      )}
      <div className="ml-auto flex gap-1">
        {views.map((view) => (
          <Button
            key={view}
            variant={view === current.view ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={view === current.view}
            className="capitalize"
            onClick={() => onChange({ view })}
          >
            {view}
          </Button>
        ))}
      </div>
    </search>
  );
}

function TaskPanel({ task, search }: { task: LocalEntity<"task">; search: string }) {
  useViewing(task);
  return (
    <aside aria-label="Task" className="grid w-full content-start gap-4 border-l p-4 md:w-96">
      <Button
        variant="ghost"
        size="sm"
        className="justify-self-end"
        render={<a href={`#/tasks${search}`}>Close</a>}
        nativeButton={false}
      />
      <Fields entity={task} />
      <About entity={task} />
    </aside>
  );
}
