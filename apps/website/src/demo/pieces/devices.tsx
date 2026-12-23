import { type TaskStatus, taskStatuses } from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { CloudOffIcon, RefreshCwIcon } from "lucide-react";
import { use, useState } from "react";
import { AddTask } from "@/components/add-task";
import { Board } from "@/components/board";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSync } from "@/hooks/use-sync";
import { useTasks } from "@/hooks/use-tasks";
import { nameOfOption } from "@/lib/fields";
import { openDevices } from "../client";
import { Stage, useLandmarks } from "../stage";

const devices = openDevices();
const names = ["Jonas, on the train", "Nora, in the studio"];
const shown = taskStatuses.filter((status) => ["next", "waiting", "done"].includes(status));

/** Two sync clients with a copy each. They only know from each other through the server. */
export default function DevicesPiece() {
  return (
    <div className="grid h-full divide-y md:grid-cols-2 md:divide-x md:divide-y-0">
      {use(devices).map(({ client, setOnline }, index) => (
        <Stage key={names[index]} client={client}>
          <Device name={names[index] ?? ""} client={client} onSwitch={setOnline} />
        </Stage>
      ))}
    </div>
  );
}

interface DeviceProps {
  name: string;
  client: SyncClient;
  onSwitch: (isOnline: boolean) => void;
}

function Device({ name, client, onSwitch }: DeviceProps) {
  const [isOnline, setIsOnline] = useState(true);
  const { pendingCount } = useSync();
  const { tasks, add, place } = useTasks({ projectId: useLandmarks().shared });
  const id = `online-${name}`;
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3 p-4 xl:[&_.grid-flow-col]:auto-cols-fr">
      <div className="flex min-h-6 items-center gap-2 text-sm">
        <span className="mr-auto font-medium">{name}</span>
        {(!isOnline || pendingCount > 0) && (
          <Badge variant="outline">
            {isOnline ? <RefreshCwIcon /> : <CloudOffIcon />}
            {isOnline ? `${pendingCount} to sync` : `Offline, ${pendingCount} to sync`}
          </Badge>
        )}
        <Label htmlFor={id} className="font-normal text-muted-foreground">
          Online
        </Label>
        <Switch
          id={id}
          checked={isOnline}
          onCheckedChange={(next) => {
            setIsOnline(next);
            onSwitch(next);
            client.requestSync();
          }}
        />
      </div>
      <Board
        columns={shown.map((status) => ({
          id: status,
          title: nameOfOption(status),
          entities: tasks.filter(({ data }) => data.status === status),
          footer: (
            <AddTask
              label={`Add task to ${nameOfOption(status)} (${name})`}
              onAdd={(title) => add(title, status)}
            />
          ),
        }))}
        details={["dueOn", "assigneeId"]}
        isOrdered
        onMove={(taskId, status, afterId) => place(taskId, status as TaskStatus, afterId)}
      />
    </div>
  );
}
