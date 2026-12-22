import { type Actor, displayName } from "@unite/contracts";
import { BotIcon } from "lucide-react";
import { Badge as Label } from "@/components/ui/badge";
import { useSync } from "./use-sync";

const colors = [
  "#1d4ed8",
  "#be123c",
  "#0f766e",
  "#b45309",
  "#6d28d9",
  "#4d7c0f",
  "#a21caf",
  "#0e7490",
];

/**
 * Members get colours in the order they joined: the same on every device, and different for as long
 * as there are enough colours.
 */
export function colorOf(actors: readonly Actor[], actorId: string): string {
  const index = actors.findIndex(({ id }) => id === actorId);
  return colors[index % colors.length] ?? "#525252";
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
  const { actors } = useSync();
  return (
    <Label className="text-white" style={{ backgroundColor: colorOf(actors, actor.id) }}>
      {actor.kind === "agent" && <BotIcon aria-hidden="true" />}
      {displayName(actor, actors)}
      {editing && " is editing"}
    </Label>
  );
}
