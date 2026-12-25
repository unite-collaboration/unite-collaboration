import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface SwipeHintProps {
  icon: LucideIcon;
  /** How far the row is pulled away, see `useSwipe`. */
  pulled: number;
  isEnough: boolean;
}

/** Below a row that somebody pulls away: what happens when they let go. The row itself has to be `relative`. */
export const SwipeHint = ({ icon: Icon, pulled, isEnough }: SwipeHintProps) =>
  pulled < 0 && (
    <span
      aria-hidden="true"
      style={{ width: -pulled, right: pulled }}
      className={cn(
        "absolute inset-y-0 flex items-center justify-center overflow-hidden transition-colors",
        isEnough ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      <Icon className="size-5 shrink-0" />
    </span>
  );
