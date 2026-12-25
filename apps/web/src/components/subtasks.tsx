import { arrayMove } from "@dnd-kit/sortable";
import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { Table, TableBody, TableCell } from "@/components/ui/table";
import { useSubtasks } from "@/hooks/use-subtasks";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { countDone } from "@/lib/subtasks";
import { AddTask } from "./add-task";
import { Section } from "./section";
import { type Drop, SortableRow, SortableRows } from "./sortable-rows";
import { TableFrame } from "./table-frame";
import { TaskCheckbox, TaskLink } from "./task-item";
import { TaskBar } from "./task-progress";

/** The steps of a task, to tick off and to put in order. Without any, there is only the way to the first one. */
export function Subtasks({ task }: { task: LocalEntity<"task"> }) {
  const { tasks, add, finish, place } = useSubtasks(task);
  /** Shown at once, until it has been stored. */
  const [held, setHeld] = useState<string[]>();
  const shown = held ? held.flatMap((id) => tasks.find((each) => each.id === id) ?? []) : tasks;
  // There is only one level of them.
  const isMain = !task.data.parentId;
  if (!tasks.length && !isMain) return null;

  async function move({ id, overId }: Drop) {
    const ids = tasks.map((each) => each.id);
    const order = arrayMove(ids, ids.indexOf(id), ids.indexOf(overId));
    setHeld(order);
    const afterId = order[order.indexOf(id) - 1] ?? null;
    await place(id, afterId).finally(() => setHeld(undefined));
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {tasks.length > 0 && (
        <Section
          title={t("Subtasks")}
          note={t("{done} of {all} done", { done: countDone(tasks), all: tasks.length })}
        >
          <TaskBar tasks={tasks} />
          <SortableRows ids={shown.map(({ id }) => id)} onDrop={(drop) => void move(drop)}>
            <TableFrame>
              <Table aria-label={t("Subtasks")} className="table-fixed">
                <TableBody>
                  {shown.map((each) => (
                    <SortableRow
                      key={each.id}
                      id={each.id}
                      name={titleOf(each)}
                      className="cursor-pointer"
                    >
                      <TableCell className="whitespace-normal py-0">
                        <span className="flex items-center gap-3 pr-4">
                          <TaskCheckbox task={each} onFinish={finish} />
                          <TaskLink task={each} fields={["dueOn", "assigneeId"]} />
                        </span>
                      </TableCell>
                    </SortableRow>
                  ))}
                </TableBody>
              </Table>
            </TableFrame>
          </SortableRows>
        </Section>
      )}
      {/* Always in the same place, so that it stays open after the first one. */}
      {isMain && <AddTask onAdd={add} label={t("Add subtask")} isLabelShown={!tasks.length} />}
    </div>
  );
}
