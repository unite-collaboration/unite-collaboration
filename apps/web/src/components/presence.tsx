import { type Actor, displayName, type Presence, photoUrl } from "@unite/contracts";
import { BotIcon, PencilIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useActors, useClient, usePresence } from "@/hooks/use-sync";
import { labelOf } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The only fixed colours in the app: they stand for people, also in the text they write together. */
const colors = [
  "#1d4ed8",
  "#be123c",
  "#0f766e",
  // No orange: that is Claude.
  "#713f12",
  "#6d28d9",
  "#4d7c0f",
  "#a21caf",
  "#0e7490",
];

/** Every agent, whoever it belongs to and whenever it joined, so that people know it at once. */
const AGENT_COLOR = "#d97757";

/**
 * Members get colours in the order they joined: the same on every device, and different for as long
 * as there are enough colours.
 */
export function colorOf(actors: readonly Actor[], actorId: string): string {
  const index = actors.findIndex(({ id }) => id === actorId);
  if (actors[index]?.kind === "agent") return AGENT_COLOR;
  return colors[index % colors.length] ?? "#525252";
}

/** The colour of a person for lines and areas. Lighter where the background is dark. */
export const toneOf = (color: string) => `color-mix(in oklab, ${color}, white var(--person-light))`;

/** The outline of something another person is at. */
export function useOutline(entityId: string, field?: string) {
  const actors = useActors();
  const [first] = useOthers(usePresence(entityId, field));
  return first && outlineOf(colorOf(actors, first.actorId));
}

const outlineOf = (color: string) => ({
  outline: `2px solid ${toneOf(color)}`,
  outlineOffset: 1,
});

/** Outlines a value in an overview as long as somebody edits it. Their face is at the record. */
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
      {actor.photo && <AvatarImage src={photoUrl(actor)} alt="" />}
      <AvatarFallback className="text-white" style={{ backgroundColor: colorOf(actors, actor.id) }}>
        {actor.kind === "agent" ? <BotIcon className="size-3.5" /> : initialsOf(actor.name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Just the face, with the name for whoever points at it or cannot see it. */
export function NamedPerson({ actor, size }: PersonProps) {
  const name = displayName(actor, useActors(), language);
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

/** Every person once, wherever else they have unite open, and nobody sees themselves. */
export function useOthers(present: readonly Presence[]): Presence[] {
  const { actorId: own } = useClient();
  const people = new Map<string, Presence>();
  for (const each of present) {
    if (each.actorId === own) continue;
    const before = people.get(each.actorId);
    // What they are writing says more than what they have open.
    if (!before || each.focus?.activity === "editing") people.set(each.actorId, each);
  }
  return [...people.values()];
}

/** Their first name, as long as it is the only one of its kind. */
function shortNameOf(actor: Actor, actors: readonly Actor[]) {
  if (actor.kind === "agent") return displayName(actor, actors, language);
  const first = actor.name.split(/\s+/)[0] ?? actor.name;
  const isShared = actors.some(({ id, name }) => id !== actor.id && name.split(/\s+/)[0] === first);
  return isShared ? displayName(actor, actors, language) : first;
}

/** What it says at their cursor in a text. */
export function nameAtCursor(actors: readonly Actor[], actorId: string) {
  const actor = actors.find(({ id }) => id === actorId);
  return actor ? shortNameOf(actor, actors) : "";
}

/** The ring lies around these, and a gap between the two keeps it in sight around a face of the same colour. */
const hereSizes = {
  /** In the corner of an icon. */
  xs: "size-3.5 text-[0.5rem]",
  /** Lower than a line of text, so that nothing moves when somebody comes. */
  sm: "size-4.5 text-[0.5625rem]",
  default: "size-6 text-[0.6875rem]",
  /** The same as the faces in a list of people. */
  lg: "size-8 text-sm",
};
const iconSizes = { xs: "size-2.5", sm: "size-3", default: "size-3.5", lg: "size-4.5" };

const ringOf = (color: string) => ({
  boxShadow: `0 0 0 1px var(--background), 0 0 0 3px ${toneOf(color)}`,
});

interface HereProps {
  actor: Actor;
  focus?: Presence["focus"];
  size?: keyof typeof hereSizes;
}

/**
 * The one sign that somebody is here right now: their face, with a ring in their colour around it. A face without
 * one always means something else, such as whose task it is.
 */
export function Here({ actor, focus, size = "sm" }: HereProps) {
  const actors = useActors();
  const color = colorOf(actors, actor.id);
  const isEditing = focus?.activity === "editing";
  const place = focus?.field ? ` ${labelOf(focus.field)}` : "";
  const name = displayName(actor, actors, language);
  const note = name + (isEditing ? t(" is editing{place}", { place }) : t(" is here"));
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            data-here={actor.id}
            className={cn(
              "person-here pointer-events-auto relative inline-flex shrink-0 rounded-full",
              hereSizes[size],
            )}
            style={ringOf(color)}
          />
        }
      >
        <Avatar aria-hidden="true" className="size-full after:hidden">
          {actor.photo && <AvatarImage src={photoUrl(actor)} alt="" />}
          <AvatarFallback
            className="font-medium text-[length:inherit] text-white leading-none"
            style={{ backgroundColor: color }}
          >
            {actor.kind === "agent" ? (
              <BotIcon className={iconSizes[size]} />
            ) : (
              initialsOf(actor.name)
            )}
          </AvatarFallback>
        </Avatar>
        {isEditing && size !== "xs" && (
          <span
            className="absolute -right-1 -bottom-1 flex size-3 items-center justify-center rounded-full text-white ring-1 ring-background"
            style={{ backgroundColor: toneOf(color) }}
          >
            <PencilIcon aria-hidden="true" className="size-2" />
          </span>
        )}
        <span className="sr-only">{note}</span>
      </TooltipTrigger>
      <TooltipContent>{note}</TooltipContent>
    </Tooltip>
  );
}

interface CirclesProps extends Pick<HereProps, "size"> {
  present: readonly Presence[];
  /** More are only counted. */
  max?: number;
  className?: string;
}

/** Several people who are here, next to each other. */
export function Circles({ present, size = "sm", max = 2, className }: CirclesProps) {
  const actors = useActors();
  const others = useOthers(present).flatMap(({ actorId, focus }) => {
    const actor = actors.find(({ id }) => id === actorId);
    return actor ? [{ actor, focus }] : [];
  });
  if (!others.length) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2 px-0.75", className)}>
      {others.slice(0, max).map(({ actor, focus }) => (
        <Here key={actor.id} actor={actor} focus={focus} size={size} />
      ))}
      {others.length > max && (
        <span className="font-medium text-muted-foreground text-xs">+{others.length - max}</span>
      )}
    </span>
  );
}

interface VisitorsProps extends Omit<CirclesProps, "present"> {
  id: string;
  field?: string;
  /** Fields that say themselves who edits them. */
  except?: readonly string[];
}

/** Who else is at this record, or at this field of it. */
export function Visitors({ id, field, except, ...props }: VisitorsProps) {
  const present = usePresence(id, field).filter(
    ({ focus }) => !(focus?.field && except?.includes(focus.field)),
  );
  return <Circles present={present} {...props} />;
}

/**
 * Around a field somebody edits, with their face on top, like the cell of a spreadsheet. It lies over what
 * is there, so that nothing moves, and needs something `relative` around it.
 */
export function Mark({ id, field }: { id: string; field: string }) {
  const style = useOutline(id, field);
  if (!style) return null;
  return (
    <span className="pointer-events-none absolute inset-0 z-20 rounded-lg" style={style}>
      <Visitors id={id} field={field} className="absolute -top-2.5 right-2" />
    </span>
  );
}
