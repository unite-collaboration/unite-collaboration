import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect } from "react";
import { Comments } from "./comments";
import { History } from "./history";
import { TextField } from "./text-field";
import { useSync } from "./use-sync";

export function TaskPanel({ task, onClose }: { task: LocalEntity<"task">; onClose: () => void }) {
  const client = useSync();

  useEffect(() => {
    client.setFocus({ entityId: task.id, field: null, activity: "viewing" });
    return () => client.setFocus(null);
  }, [client, task.id]);

  return (
    <aside
      aria-label="Task"
      className="grid w-full content-start gap-4 border-neutral-200 border-l p-4 md:w-96"
    >
      <button type="button" className="justify-self-end text-sm underline" onClick={onClose}>
        Close
      </button>
      <TextField entity={task} field="title" value={task.data.title} label="Title" required />
      <label className="grid gap-1 text-sm">
        Status
        <select
          className="field"
          value={task.data.status}
          onChange={(event) =>
            void client.update("task", task.id, { status: event.target.value as TaskStatus })
          }
        >
          {taskStatuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </label>
      <TextField entity={task} field="notes" value={task.data.notes} label="Notes" multiline />
      <Comments targetId={task.id} />
      <History entity={task} />
      <button
        type="button"
        className="justify-self-start text-red-700 text-sm underline"
        onClick={() => void client.delete("task", task.id)}
      >
        Delete task
      </button>
    </aside>
  );
}
