import { nextTaskOf } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { rememberLast } from "./remember";

type Opportunity = LocalEntity<"opportunity">;
type Task = LocalEntity<"task">;

export const isOpen = ({ data }: Opportunity) => data.stage !== "won" && data.stage !== "lost";

const groupByRecord = rememberLast(
  (tasks: readonly Task[], references: readonly LocalEntity<"reference">[]) => {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const found = new Map<string, Set<Task>>();
    const add = (recordId: string | null, task: Task | undefined) => {
      if (!recordId || !task) return;
      const inside = found.get(recordId);
      if (inside) inside.add(task);
      else found.set(recordId, new Set([task]));
    };
    for (const task of tasks) add(task.data.aboutId, task);
    for (const { data } of references) {
      // One that is only mentioned in a text can be about anything.
      if (data.kind === "mentioned") continue;
      add(data.fromId, byId.get(data.toId));
      add(data.toId, byId.get(data.fromId));
    }
    return new Map([...found].map(([id, inside]) => [id, [...inside]]));
  },
);

/** The tasks about a record: those that say so themselves, and those that somebody connected with it. */
export const tasksAbout = (client: SyncClient, id: string): readonly Task[] =>
  groupByRecord(client.list("task"), client.list("reference")).get(id) ?? [];

/** What happens next. Without anything, an opportunity is about to be forgotten. */
export const nextStepOf = (client: SyncClient, id: string) => nextTaskOf(tasksAbout(client, id));

export const projectOf = (client: SyncClient, id: string) =>
  client.list("project").find(({ data }) => data.opportunityId === id);

/** What a project knows from the opportunity that was won. */
export const projectFrom = ({ id, data }: Opportunity) => ({
  name: data.name,
  opportunityId: id,
  companyId: data.companyId,
  contactId: data.contactId,
  ownerId: data.ownerId,
});
