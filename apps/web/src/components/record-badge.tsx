import type { LocalEntity } from "@unite/sync";
import { Badge } from "@/components/ui/badge";
import { isOutdated, stateOf, textTones } from "@/lib/choices";
import { nameOfOption } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface RecordProps {
  entity: LocalEntity;
  className?: string;
}

/** What a record is, by the icon of its list, and how far it is, by the colour of its status. */
export function RecordIcon({ entity, className }: RecordProps) {
  const Icon = typeIcons[entity.type];
  const state = stateOf(entity);
  return Icon ? (
    <Icon
      aria-hidden="true"
      className={cn(
        "size-4 shrink-0",
        state ? textTones[state.tone] : "text-muted-foreground",
        className,
      )}
    />
  ) : null;
}

/** The emoji in front of a title, if somebody chose one. */
export const emojiOf = ({ data }: Pick<LocalEntity, "data">) =>
  "icon" in data ? data.icon.trim() : "";

/** The title of a record, the way it is shown everywhere: with its emoji, and crossed out if it no longer applies. */
export function RecordTitle({ entity }: { entity: LocalEntity }) {
  const emoji = emojiOf(entity);
  return (
    <span className={cn(isOutdated(entity) && "text-muted-foreground line-through")}>
      {emoji && <span aria-hidden="true">{emoji} </span>}
      {titleOf(entity) || t("Untitled")}
    </span>
  );
}

/** The same in words, for whoever points at it. */
export function kindOf(entity: LocalEntity) {
  const state = stateOf(entity);
  const name = typeNames[entity.type];
  return state ? `${name}: ${nameOfOption(state.option)}` : name;
}

/** Another record, wherever one is mentioned. */
export const RecordBadge = ({ entity, className }: RecordProps) => (
  <Badge
    variant="outline"
    title={`${titleOf(entity)} (${kindOf(entity)})`}
    className={cn("min-w-0 max-w-full shrink justify-start align-middle", className)}
  >
    <RecordIcon entity={entity} />
    <span className="truncate">
      <RecordTitle entity={entity} />
    </span>
  </Badge>
);
