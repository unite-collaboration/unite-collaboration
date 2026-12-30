import type { Actor, AgentRequest } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  CircleCheckIcon,
  CircleHelpIcon,
  CircleSlashIcon,
  LoaderCircleIcon,
  type LucideIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { Tone } from "./choices";
import { t } from "./i18n";
import { rememberedActor } from "./session";

export type Automation = LocalEntity<"automation">;
export type Run = LocalEntity<"run">;

/** The person behind an agent, or whoever it is themselves. */
const personOf = (actors: readonly Actor[], id: string) =>
  actors.find((actor) => actor.id === id)?.ownerId ?? id;

export const isMine = (actors: readonly Actor[], { createdBy }: Pick<LocalEntity, "createdBy">) =>
  personOf(actors, createdBy) === rememberedActor()?.id;

/** Whether only somebody else can change it, as the server sees it as well. What nobody looks after any more is free. */
export function belongsToOther(actors: readonly Actor[], entity: LocalEntity) {
  if (entity.type !== "automation" || isMine(actors, entity)) return false;
  const owner = actors.find(({ id }) => id === personOf(actors, entity.createdBy));
  return owner !== undefined && !owner.disabled;
}

/** Until the server has heard of it, it waits as well. */
export const requestOf = ({ request }: Run): AgentRequest =>
  request ?? {
    agentId: "",
    state: "waiting",
    problem: null,
    sessionUrl: null,
  };

export type RunState = "running" | "asks" | "done" | "failed" | "cancelled";

export function stateOfRun(run: Run): RunState {
  const { state, needsYou } = requestOf(run);
  if (state === "failed" || state === "cancelled") return state;
  if (state !== "done") return "running";
  return needsYou ? "asks" : "done";
}

export const runLooks: Record<RunState, { name: string; tone: Tone; icon: LucideIcon }> = {
  running: { name: t("Running"), tone: "blue", icon: LoaderCircleIcon },
  asks: { name: t("Waits for you"), tone: "amber", icon: CircleHelpIcon },
  done: { name: t("Finished"), tone: "green", icon: CircleCheckIcon },
  failed: { name: t("Failed"), tone: "red", icon: TriangleAlertIcon },
  cancelled: { name: t("Stopped"), tone: "gray", icon: CircleSlashIcon },
};

export const byNewest = (a: LocalEntity, b: LocalEntity) => b.createdAt.localeCompare(a.createdAt);
