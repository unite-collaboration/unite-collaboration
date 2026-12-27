import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CircleCheckIcon } from "lucide-react";
import { Board } from "@/components/board";
import { CreateButton } from "@/components/create-record";
import { FilterMenu, SortField } from "@/components/filter-menu";
import {
  ChoiceFilter,
  FilterSelect,
  usePeopleOptions,
  useProjectOptions,
} from "@/components/filter-select";
import { ImportHint } from "@/components/import-hint";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { RecordTable } from "@/components/record-table";
import { TasksByDate } from "@/components/tasks-by-date";
import { TasksGiven } from "@/components/tasks-given";
import { Toolbar, Views } from "@/components/toolbar";
import { type Sorting, useSorting } from "@/hooks/use-sorting";
import { useList } from "@/hooks/use-sync";
import { type TaskView, useTasks, useTaskView } from "@/hooks/use-tasks";
import { lookOf } from "@/lib/choices";
import { fieldOf, nameOfOption } from "@/lib/fields";
import { t } from "@/lib/i18n";

/** How far back a board shows what is done. */
const DONE_DAYS = 14;

/** What there is to do: as a board to plan with, or as a table to work through. */
export function TasksPage() {
  const { current, filter, search, change } = useTaskView();
  const { tasks, given, add, place } = useTasks(filter, {
    keepsDated: current.view === "days",
    keepsInbox: current.view === "board" || current.view === "table",
  });
  const listed = tasks.filter(({ data }) => !current.status || data.status === current.status);
  const hasAny = useList("task").length > 0;
  const { sorted, sorting } = useSorting("task", listed as readonly LocalEntity[]);
  const preset = {
    ...(filter.projectId && { projectId: filter.projectId }),
    ...(filter.assigneeId && { assigneeId: filter.assigneeId }),
    ...(current.status && { status: current.status }),
  };
  return (
    <Page
      title={t("Tasks")}
      layout={current.view === "board" ? "screen" : "wide"}
      actions={<CreateButton type="task" preset={preset} />}
    >
      <Filters current={current} sorting={sorting} onChange={change} />
      {current.view === "board" ? (
        <Board
          columns={taskStatuses.map((status) => ({
            id: status,
            title: nameOfOption(status),
            entities: tasks.filter(({ data }) => data.status === status),
            look: lookOf("status", status),
            days: status === "done" ? DONE_DAYS : undefined,
          }))}
          details={["parentId", "waitingFor", "dueOn", "projectId", "assigneeId"]}
          search={search}
          isOrdered
          addLabel={t("New task")}
          onAdd={(title, status) => add(title, status as TaskStatus)}
          onMove={(id, status, afterId) => place(id, status as TaskStatus, afterId)}
        />
      ) : current.view === "days" ? (
        <TasksByDate tasks={tasks} search={search} />
      ) : current.view === "given" ? (
        <TasksGiven tasks={given()} search={search} />
      ) : listed.length ? (
        <RecordTable type="task" entities={sorted} search={search} sorting={sorting} />
      ) : (
        <Nothing icon={CircleCheckIcon} title={t("Nothing to do here")}>
          {!hasAny && <ImportHint />}
        </Nothing>
      )}
    </Page>
  );
}

interface FiltersProps {
  current: TaskView;
  sorting: Sorting;
  onChange: (changes: Partial<TaskView>) => void;
}

function Filters({ current, sorting, onChange }: FiltersProps) {
  const people = usePeopleOptions();
  const projects = useProjectOptions();
  const field = fieldOf("task", "status");
  const isTable = current.view === "table";
  const status = isTable ? current.status : "";
  return (
    <Toolbar>
      <Views
        views={[
          { id: "board", title: t("Board") },
          { id: "days", title: t("By date") },
          { id: "table", title: t("Table") },
          { id: "given", title: t("Given to others") },
        ]}
        current={current.view}
        onChange={(view) => onChange({ view: view as TaskView["view"] })}
      />
      <FilterMenu
        count={[status, current.who, current.when, current.project].filter(Boolean).length}
        onClear={() => onChange({ who: "", when: "", project: "", status: "" })}
      >
        {/* A board shows every status next to the others. */}
        {isTable && field && (
          <ChoiceFilter
            field={field}
            value={status}
            onChange={(value) => onChange({ status: value })}
          />
        )}
        <FilterSelect
          label={t("Who")}
          all={t("Everyone")}
          value={current.who}
          options={[
            { value: "me", label: t("My tasks") },
            { value: "nobody", label: t("Nobody yet") },
            ...people,
          ]}
          onChange={(who) => onChange({ who })}
        />
        <FilterSelect
          label={t("When")}
          all={t("Any time")}
          value={current.when}
          options={[
            { value: "today", label: t("Today") },
            { value: "week", label: t("Next 7 days") },
          ]}
          onChange={(when) => onChange({ when: when as TaskView["when"] })}
        />
        <FilterSelect
          label={t("Project")}
          all={t("All projects")}
          value={current.project}
          options={projects}
          onChange={(project) => onChange({ project })}
        />
        {isTable && <SortField type="task" sorting={sorting} />}
      </FilterMenu>
    </Toolbar>
  );
}
