import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How much is new somewhere, looking the same wherever it is. */
export function NewCount({ count, className }: { count: number; className?: string }) {
  return (
    <span
      // Another number is something new.
      key={count}
      data-slot="new-count"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-news px-1.5 font-medium text-white text-xs tabular-nums",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {t("new")}</span>
    </span>
  );
}
