import { XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChipProps {
  name: string;
  /** What the looks say to those who can see them. */
  kind: string;
  /** Not everything leads somewhere. */
  href?: string | undefined;
  /** The record, for the menu of a right click. */
  record?: string;
  icon?: ReactNode;
  note?: ReactNode;
  className?: string;
  removeLabel: string;
  /** Not everything can be taken away here. */
  onRemove?: () => void;
}

/** One of several that belong here, such as somebody at a meeting or a record it is about. */
export function Chip(props: ChipProps) {
  const { name, kind, href, record, icon, note, className, removeLabel, onRemove } = props;
  const label = (
    <>
      {icon}
      <span className="truncate">{name}</span>
      {note && <span className="shrink-0 font-normal text-muted-foreground text-xs">{note}</span>}
      <span className="sr-only"> ({kind})</span>
    </>
  );
  return (
    <li data-record={record} title={kind} className="min-w-0 max-w-full">
      <Badge
        variant="outline"
        className={cn(
          "h-8 max-w-full gap-0.5 bg-card pr-1 text-sm",
          !onRemove && "pr-3",
          className,
        )}
      >
        {href ? (
          <a
            href={href}
            className="flex min-w-0 items-center gap-1.5 rounded-full outline-none hover:underline focus-visible:underline [&>svg]:size-4"
          >
            {label}
          </a>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5">{label}</span>
        )}
        {onRemove && (
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground"
            aria-label={removeLabel}
            onClick={onRemove}
          >
            <XIcon />
          </Button>
        )}
      </Badge>
    </li>
  );
}
