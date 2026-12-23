import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CircleCheckIcon } from "lucide-react";
import { AddTask } from "@/components/add-task";
import { Board } from "@/components/board";
import { CreateButton } from "@/components/create-record";
import { ActorOptions, LinkOptions } from "@/components/field-input";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { RecordTable } from "@/components/record-table";
import { Toolbar, Views } from "@/components/toolbar";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useSorting } from "@/hooks/use-sorting";
import { searchOf, type TaskView, useTasks, useTaskView } from "@/hooks/use-tasks";
import { nameOfOption } from "@/lib/fields";

/** What there is to do: as a board to plan with, or as a table to work through. */
export function TasksPage() {
  const { current, filter, search, change } = useTaskView();
  const { tasks, add, place } = useTasks(filter);
  const { sorted, sorting } = useSorting("task", tasks as readonly LocalEntity[]);
  const preset = {
    ...(filter.projectId && { projectId: filter.projectId }),
    ...(filter.assigneeId && { assigneeId: filter.assigneeId }),
  };
  return (
    <Page
      title="Tasks"
      layout={current.view === "board" ? "screen" : "wide"}
      actions={<CreateButton type="task" preset={preset} />}
    >
      <Filters current={current} onChange={change} />
      {current.view === "board" ? (
        <Board
          columns={taskStatuses.map((status) => ({
            id: status,
            title: nameOfOption(status),
            entities: tasks.filter(({ data }) => data.status === status),
            footer: (
              <AddTask
                label={`Add task to ${nameOfOption(status)}`}
                onAdd={(title) => add(title, status)}
              />
            ),
          }))}
          details={["dueOn", "projectId", "assigneeId"]}
          search={search}
          isOrdered
          onMove={(id, status, afterId) => place(id, status as TaskStatus, afterId)}
        />
      ) : tasks.length ? (
        <RecordTable type="task" entities={sorted} search={search} sorting={sorting} />
      ) : (
        <Nothing icon={CircleCheckIcon} title="Nothing to do here" />
      )}
    </Page>
  );
}

interface FiltersProps {
  current: TaskView;
  onChange: (changes: Partial<TaskView>) => void;
}

function Filters({ current, onChange }: FiltersProps) {
  return (
    <Toolbar>
      <Views
        views={[
          { id: "board", title: "Board" },
          { id: "table", title: "Table" },
        ]}
        current={current.view}
        onChange={(view) => onChange({ view: view as TaskView["view"] })}
      />
      <div className="grid w-full grid-cols-3 items-center gap-2 sm:ml-auto sm:flex sm:w-auto">
        {searchOf({ ...current, view: "board" }) && (
          <Button
            variant="ghost"
            size="sm"
            className="order-last sm:order-none"
            onClick={() => onChange({ who: "", when: "", project: "" })}
          >
            Clear
          </Button>
        )}
        <NativeSelect
          size="sm"
          aria-label="Who"
          className="w-full sm:w-auto"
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
          className="w-full sm:w-auto"
          value={current.when}
          onChange={(event) => onChange({ when: event.target.value as TaskView["when"] })}
        >
          <NativeSelectOption value="">Any time</NativeSelectOption>
          <NativeSelectOption value="today">Today</NativeSelectOption>
          <NativeSelectOption value="week">Next 7 days</NativeSelectOption>
        </NativeSelect>
        <NativeSelect
          size="sm"
          aria-label="Project"
          className="w-full sm:w-auto sm:max-w-48"
          value={current.project}
          onChange={(event) => onChange({ project: event.target.value })}
        >
          <NativeSelectOption value="">All projects</NativeSelectOption>
          <LinkOptions types={["project"]} />
        </NativeSelect>
      </div>
    </Toolbar>
  );
}
