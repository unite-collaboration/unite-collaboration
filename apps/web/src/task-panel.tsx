import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Attachments } from "./attachments";
import { Comments } from "./comments";
import { History } from "./history";
import { TextField } from "./text-field";
import { useSync } from "./use-sync";

export function TaskPanel({ task }: { task: LocalEntity<"task"> }) {
  const client = useSync();

  useEffect(() => {
    client.setFocus({ entityId: task.id, field: null, activity: "viewing" });
    return () => client.setFocus(null);
  }, [client, task.id]);

  return (
    <aside aria-label="Task" className="grid w-full content-start gap-4 border-l p-4 md:w-96">
      <Button
        variant="ghost"
        size="sm"
        className="justify-self-end"
        render={<a href="#/tasks">Close</a>}
        nativeButton={false}
      />
      <TextField entity={task} field="title" value={task.data.title} label="Title" required />
      <div className="grid gap-1">
        <Label htmlFor="status">Status</Label>
        <NativeSelect
          id="status"
          value={task.data.status}
          onChange={(event) =>
            void client.update("task", task.id, { status: event.target.value as TaskStatus })
          }
        >
          {taskStatuses.map((status) => (
            <NativeSelectOption key={status}>{status}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <TextField entity={task} field="notes" value={task.data.notes} label="Notes" multiline />
      <Attachments targetId={task.id} />
      <Comments targetId={task.id} />
      <History entity={task} />
      <Button
        variant="destructive"
        size="sm"
        className="justify-self-start"
        onClick={() => void client.delete("task", task.id)}
      >
        Delete task
      </Button>
    </aside>
  );
}
