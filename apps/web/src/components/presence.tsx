import { type Actor, displayName, type Presence, photoUrl } from "@unite/contracts";
import { BotIcon, PencilIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { follow } from "@/hooks/use-following";
import { useActors, useClient, usePresence } from "@/hooks/use-sync";
import { AGENT_COLOR, colorOf, initialsOf } from "@/lib/faces";
import { labelOf } from "@/lib/fields";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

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

interface PersonProps {
  actor: Actor;
  size?: "sm" | "default" | "lg" | "fill";
}

/** Somebody's face, with `fill` as large as what is around it. The name has to stand next to it, or use `NamedPerson`. */
export function Person({ actor, size = "sm" }: PersonProps) {
  const actors = useActors();
  return (
    <Avatar
      size={size === "fill" ? "default" : size}
      aria-hidden="true"
      className={cn(size === "fill" && "size-full")}
    >
      {actor.photo && <AvatarImage src={photoUrl(actor)} alt="" />}
      <AvatarFallback
        className={cn("text-white", size === "fill" && "text-[length:inherit]")}
        style={{ backgroundColor: colorOf(actors, actor.id) }}
      >
        {actor.kind === "agent" ? <BotIcon className="size-3.5" /> : initialsOf(actor.name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** The face of the agent where it can be called, whether somebody has connected theirs or not. */
export const AgentFace = () => (
  <Avatar size="sm" aria-hidden="true">
    <AvatarFallback className="text-white" style={{ backgroundColor: AGENT_COLOR }}>
      <BotIcon className="size-3.5" />
    </AvatarFallback>
  </Avatar>
);

/** Just the face, with the name for whoever points at it or cannot see it. */
export function NamedPerson({ actor, size }: PersonProps) {
  const short = displayName(actor, useActors(), language);
  // There is room for all of it.
  const name = actor.kind === "human" ? actor.name : short;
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

/** What it says at their cursor in a text. */
export function nameAtCursor(actors: readonly Actor[], actorId: string) {
  const actor = actors.find(({ id }) => id === actorId);
  return actor ? displayName(actor, actors, language) : "";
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
  /** As large as what is around it. */
  fill: "size-full text-[length:inherit]",
};
const iconSizes = {
  xs: "size-2.5",
  sm: "size-3",
  default: "size-3.5",
  lg: "size-4.5",
  fill: "size-1/2",
};

const ringOf = (color: string) => ({
  boxShadow: `0 0 0 1px var(--background), 0 0 0 3px ${toneOf(color)}`,
});

interface HereProps {
  actor: Actor;
  focus?: Presence["focus"];
  size?: keyof typeof hereSizes;
  /** Whether a click follows them through the app. Not inside of a link, which leads somewhere itself. */
  canFollow?: boolean;
}

/**
 * The one sign that somebody is here right now: their face, with a ring in their colour around it. A face without
 * one always means something else, such as whose task it is.
 */
export function Here({ actor, focus, size = "sm", canFollow = false }: HereProps) {
  const actors = useActors();
  const color = colorOf(actors, actor.id);
  const isEditing = focus?.activity === "editing";
  const place = focus?.field ? ` ${labelOf(focus.field)}` : "";
  const name = displayName(actor, actors, language);
  const note = name + (isEditing ? t(" is editing{place}", { place }) : t(" is here"));
  const hint = canFollow ? `${note}. ${t("Click to follow")}` : note;
  const circle = {
    "data-here": actor.id,
    className: cn(
      "person-here pointer-events-auto relative inline-flex shrink-0 rounded-full",
      hereSizes[size],
      canFollow &&
        "cursor-pointer outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5",
    ),
    style: ringOf(color),
  };
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          canFollow ? (
            <button type="button" {...circle} onClick={() => follow(actor.id)} />
          ) : (
            <span {...circle} />
          )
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
        <span className="sr-only">{hint}</span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

interface CirclesProps extends Pick<HereProps, "size" | "canFollow"> {
  present: readonly Presence[];
  /** More are only counted. */
  max?: number;
  className?: string;
}

/** Several people who are here, next to each other. */
export function Circles({
  present,
  size = "sm",
  max = 2,
  canFollow = false,
  className,
}: CirclesProps) {
  const actors = useActors();
  const others = useOthers(present).flatMap(({ actorId, focus }) => {
    const actor = actors.find(({ id }) => id === actorId);
    return actor ? [{ actor, focus }] : [];
  });
  if (!others.length) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2 px-0.75", className)}>
      {others.slice(0, max).map(({ actor, focus }) => (
        <Here key={actor.id} actor={actor} focus={focus} size={size} canFollow={canFollow} />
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
