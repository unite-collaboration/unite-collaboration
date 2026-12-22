import { type Actor, displayName } from "@unite/contracts";
import { BotIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge as Label } from "@/components/ui/badge";
import { labelOf } from "./fields";
import { useActors, usePresence } from "./use-sync";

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

/** The outline of something another person is at. */
export function useOutline(entityId: string, field?: string) {
  const actors = useActors();
  const [first] = usePresence(entityId, field);
  return first && { outline: `2px solid ${colorOf(actors, first.actorId)}`, outlineOffset: 2 };
}

/** Marks a value as long as somebody edits it, in any view. */
export function Live({ id, field, children }: { id: string; field: string; children: ReactNode }) {
  const style = useOutline(id, field);
  return (
    <span data-live={style && field} className="rounded-sm" style={style}>
      {children}
    </span>
  );
}

/** Who else is on this entity, or on this field of it. */
export function Visitors({ id, field }: { id: string; field?: string }) {
  const actors = useActors();
  return usePresence(id, field).map(({ sessionId, actorId, focus }) => {
    const actor = actors.find((each) => each.id === actorId);
    if (!actor) return null;
    const place = focus?.field && field === undefined ? ` ${labelOf(focus.field)}` : "";
    return (
      <Badge key={sessionId} actor={actor}>
        {focus?.activity === "editing" && ` is editing${place}`}
      </Badge>
    );
  });
}

export function Badge({ actor, children }: { actor: Actor; children?: ReactNode }) {
  const actors = useActors();
  return (
    <Label className="text-white" style={{ backgroundColor: colorOf(actors, actor.id) }}>
      {actor.kind === "agent" && <BotIcon aria-hidden="true" />}
      {displayName(actor, actors)}
      {children}
    </Label>
  );
}
