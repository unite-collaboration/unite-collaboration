import type { EntityData, EntityDataByType, EntityType } from "./entities.js";

/** What has to be said before something can go on, and by which field. */
export interface Requirement {
  field: "assigneeId" | "lostReason";
  /** For agents, and for whoever sends it past the app. */
  message: string;
}

/**
 * What is missing for a step somebody is about to take. The app asks for it, and the server refuses without
 * it. What has been that way for longer can still be changed otherwise.
 */
export function missingFor(
  type: EntityType,
  data: EntityData,
  before?: EntityData,
): Requirement | undefined {
  if (type === "task") {
    const [now, then] = [data, before] as [Task, Task | undefined];
    if (now.status === "inbox" || now.assigneeId) return undefined;
    if (then && then.status === now.status && then.assigneeId === now.assigneeId) return undefined;
    return {
      field: "assigneeId",
      message: "Outside of the inbox, a task needs somebody responsible: give an assigneeId",
    };
  }
  if (type === "opportunity") {
    const [now, then] = [data, before] as [Opportunity, Opportunity | undefined];
    if (now.stage !== "lost" || now.lostReason.trim()) return undefined;
    if (then && then.stage === now.stage && then.lostReason === now.lostReason) return undefined;
    return { field: "lostReason", message: "Say why it was lost: give a lostReason" };
  }
  return undefined;
}

type Task = EntityDataByType["task"];
type Opportunity = EntityDataByType["opportunity"];
