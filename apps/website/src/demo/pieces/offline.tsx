import type { SyncClient } from "@unite/sync";
import { CloudCheckIcon, CloudOffIcon, LaptopIcon, SmartphoneIcon } from "lucide-react";
import { use, useSyncExternalStore } from "react";
import { AddTask } from "@/components/add-task";
import { TaskCheckbox } from "@/components/task-item";
import { Switch } from "@/components/ui/switch";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SyncProvider, useClient, useList, useSync } from "@/hooks/use-sync";
import { cn } from "@/lib/utils";
import { type Line, landmarks, openDevice } from "../client";
import { mia, robin } from "../workspace";

const devices = Promise.all([openDevice(robin, "mac"), openDevice(mia, "phone")]);

/** Two devices with a copy each. The connection of the phone can be cut, and nobody has to stop working. */
export default function OfflinePiece() {
  const [mac, phone] = use(devices);
  return (
    <TooltipProvider>
      <div className="grid gap-4 p-4 sm:p-8 md:grid-cols-2 md:gap-8">
        <Device client={mac.client} name="Robin's Mac" icon={LaptopIcon} />
        <Device client={phone.client} name="Mia's iPhone" icon={SmartphoneIcon} line={phone.line} />
      </div>
    </TooltipProvider>
  );
}

interface DeviceProps {
  client: SyncClient;
  name: string;
  icon: typeof LaptopIcon;
  line?: Line;
}

function Device({ client, name, icon: Icon, line }: DeviceProps) {
  return (
    <SyncProvider client={client}>
      <div className="flex flex-col rounded-2xl border bg-card shadow-xl shadow-foreground/5">
        <div className="flex h-14 items-center gap-2.5 border-b px-4 font-medium text-sm">
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="mr-auto">{name}</span>
          {line ? <Connection line={line} /> : <State />}
        </div>
        <Tasks />
      </div>
    </SyncProvider>
  );
}

function Connection({ line }: { line: Line }) {
  const isUp = useSyncExternalStore(line.subscribe, () => line.isUp);
  return (
    <>
      <State />
      <Switch
        aria-label="Connection of the phone"
        checked={isUp}
        onCheckedChange={(checked) => line.set(checked)}
      />
    </>
  );
}

function State() {
  const { status, pendingCount } = useSync();
  const isOn = status === "online";
  const Icon = isOn ? CloudCheckIcon : CloudOffIcon;
  return (
    <span
      role="status"
      className={cn(
        "flex items-center gap-1.5 text-xs",
        isOn ? "text-muted-foreground" : "text-amber-700 dark:text-amber-400",
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      {isOn ? "In sync" : pendingCount ? `Offline, ${pendingCount} waiting` : "Offline"}
    </span>
  );
}

function Tasks() {
  const client = useClient();
  const tasks = useList("task").filter(
    ({ data }) => data.projectId === landmarks.project && data.status !== "waiting",
  );
  return (
    <div className="flex flex-1 flex-col gap-3 p-4">
      <ul className="flex flex-col">
        {tasks.slice(-6).map((task) => (
          <li key={task.id} className="flex items-center gap-3 px-1 py-2 text-sm">
            <TaskCheckbox
              task={task}
              onFinish={(id, isDone) =>
                void client.update("task", id, { status: isDone ? "done" : "next" })
              }
            />
            <span
              className={cn(
                "truncate transition-colors",
                task.data.status === "done" && "text-muted-foreground line-through",
              )}
            >
              {task.data.title}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-auto">
        <AddTask
          onAdd={(title) =>
            client.create("task", { title, status: "next", projectId: landmarks.project })
          }
        />
      </div>
    </div>
  );
}
