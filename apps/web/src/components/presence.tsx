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

/** Outlines a value in an overview as long as somebody edits it. Their flag is at the record. */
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

export function nameOnFlag(actors: readonly Actor[], actorId: string) {
  const actor = actors.find(({ id }) => id === actorId);
  return actor ? shortNameOf(actor, actors) : "";
}

const flagStyle =
  "person-flag inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[5px] font-medium text-white";
const flagSizes = {
  /** Only the initials, where there is room for no more than an icon. */
  xs: "h-3.5 rounded-[4px] px-1 text-[0.5625rem] leading-none",
  sm: "h-4 px-1.5 text-[0.6875rem] leading-none",
  default: "h-6 rounded-lg px-2 text-xs",
};

interface FlagProps {
  presence: Presence;
  size?: keyof typeof flagSizes;
}

/**
 * The one sign that somebody is here right now: their name on their colour, the same as at their cursor in
 * a text. A face always means something else, such as whose task it is.
 */
export function Flag({ presence: { actorId, focus }, size = "sm" }: FlagProps) {
  const actors = useActors();
  const actor = actors.find(({ id }) => id === actorId);
  if (!actor) return null;
  const isEditing = focus?.activity === "editing";
  const place = focus?.field ? ` ${labelOf(focus.field)}` : "";
  const note = isEditing ? t(" is editing{place}", { place }) : t(" is here");
  return (
    <span
      data-flag={actor.id}
      title={displayName(actor, actors, language) + note}
      className={cn(flagStyle, flagSizes[size])}
      style={{ backgroundColor: toneOf(colorOf(actors, actor.id)) }}
    >
      {isEditing && size !== "xs" && (
        <PencilIcon aria-hidden="true" className="size-2.5 shrink-0" />
      )}
      <span className="max-w-28 truncate">
        {size === "xs" ? initialsOf(actor.name) : shortNameOf(actor, actors)}
      </span>
      <span className="sr-only">{note}</span>
    </span>
  );
}

/** In a list of people, the name itself is the flag of those who are here. */
export function NameFlag({ actor }: { actor: Actor }) {
  const actors = useActors();
  return (
    <span
      data-flag={actor.id}
      className={cn(flagStyle, "h-5 min-w-0 max-w-full shrink px-1.5 text-sm")}
      style={{ backgroundColor: toneOf(colorOf(actors, actor.id)) }}
    >
      <span className="truncate">{displayName(actor, actors, language)}</span>
      <span className="sr-only">{t(" is here")}</span>
    </span>
  );
}

interface FlagsProps extends Pick<FlagProps, "size"> {
  present: readonly Presence[];
  /** More are only counted. */
  max?: number;
  className?: string;
}

/** The flags of several people, next to each other. */
export function Flags({ present, size = "sm", max = 2, className }: FlagsProps) {
  const others = useOthers(present);
  if (!others.length) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      {others.slice(0, max).map((each) => (
        <Flag key={each.actorId} presence={each} size={size} />
      ))}
      {others.length > max && (
        <span className={cn(flagStyle, flagSizes[size], "bg-muted-foreground")}>
          +{others.length - max}
        </span>
      )}
    </span>
  );
}

interface VisitorsProps extends Omit<FlagsProps, "present"> {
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
  return <Flags present={present} {...props} />;
}

/**
 * Around a field somebody edits, with their flag on top, like the cell of a spreadsheet. It lies over what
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
