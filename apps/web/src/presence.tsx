import type { Actor } from "@unite/contracts";
import { useSync } from "./use-sync";

const colors = ["#0f766e", "#b45309", "#6d28d9", "#be123c", "#1d4ed8", "#4d7c0f"];

/** Every device shows the same person in the same colour. */
export function colorOf(actorId: string) {
  let sum = 0;
  for (const character of actorId) sum += character.charCodeAt(0);
  return colors[sum % colors.length];
}

export interface Visitor {
  sessionId: string;
  actor: Actor;
  editing: boolean;
}

/** Who else is on this entity, or on this field of it. */
export function useVisitors(entityId: string, field?: string): Visitor[] {
  const { presence, actors } = useSync();
  return presence.flatMap(({ sessionId, actorId, focus }) => {
    const actor = actors.find(({ id }) => id === actorId);
    if (!actor || focus?.entityId !== entityId) return [];
    if (field !== undefined && focus.field !== field) return [];
    return [{ sessionId, actor, editing: focus.activity === "editing" }];
  });
}

export function Badge({ actor, editing }: { actor: Actor; editing?: boolean }) {
  return (
    <span
      className="rounded px-1.5 py-0.5 font-medium text-white text-xs"
      style={{ backgroundColor: colorOf(actor.id) }}
    >
      {actor.name}
      {actor.kind === "agent" && " (agent)"}
      {editing && " is editing"}
    </span>
  );
}
