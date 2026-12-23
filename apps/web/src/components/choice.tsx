import { Badge } from "@/components/ui/badge";
import { badgeTones, lookOf, textTones } from "@/lib/choices";
import { nameOfOption } from "@/lib/fields";
import { cn } from "@/lib/utils";

interface ChoiceProps {
  /** Name of the field. The same word can mean something else in another one. */
  field: string;
  option: string;
  className?: string;
}

/** One of several options, such as a status, in its colour. */
export function Choice({ field, option, className }: ChoiceProps) {
  const { tone, icon: Icon } = lookOf(field, option);
  return (
    <Badge className={cn(badgeTones[tone], className)}>
      {Icon && <Icon aria-hidden="true" />}
      {nameOfOption(option)}
    </Badge>
  );
}

/** Only the icon, where the name stands next to it. */
export function ChoiceIcon({ field, option, className }: ChoiceProps) {
  const { tone, icon: Icon } = lookOf(field, option);
  return Icon ? (
    <Icon aria-hidden="true" className={cn("size-4 shrink-0", textTones[tone], className)} />
  ) : null;
}
