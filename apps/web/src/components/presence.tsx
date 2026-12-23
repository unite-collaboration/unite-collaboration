import { type Actor, displayName } from "@unite/contracts";
import { BotIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useActors, usePresence } from "@/hooks/use-sync";
import { labelOf } from "@/lib/fields";

/** The only fixed colours in the app: they stand for people, also in the text they write together. */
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

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => [...word][0] ?? "")
    .filter((_, index, all) => index === 0 || index === all.length - 1)
    .join("")
    .toUpperCase();

interface PersonProps {
  actor: Actor;
  size?: "sm" | "default" | "lg";
}

/** Somebody's face. The name has to stand next to it, or use `NamedPerson`. */
export function Person({ actor, size = "sm" }: PersonProps) {
  const actors = useActors();
  return (
    <Avatar size={size} aria-hidden="true">
      <AvatarFallback className="text-white" style={{ backgroundColor: colorOf(actors, actor.id) }}>
        {actor.kind === "agent" ? <BotIcon className="size-3.5" /> : initialsOf(actor.name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Just the face, with the name for whoever points at it or cannot see it. */
export function NamedPerson({ actor, size, note = "" }: PersonProps & { note?: string }) {
  const name = displayName(actor, useActors()) + note;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        <Person actor={actor} size={size} />
        <span className="sr-only">{name}</span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}

/** Who else is on this entity, or on this field of it. */
export function Visitors({ id, field }: { id: string; field?: string }) {
  const actors = useActors();
  return usePresence(id, field).map(({ sessionId, actorId, focus }) => {
    const actor = actors.find((each) => each.id === actorId);
    if (!actor) return null;
    const place = focus?.field && field === undefined ? ` ${labelOf(focus.field)}` : "";
    const note = focus?.activity === "editing" ? ` is editing${place}` : "";
    return <NamedPerson key={sessionId} actor={actor} note={note} />;
  });
}
