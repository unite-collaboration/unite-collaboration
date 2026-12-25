import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type Tone, textTones } from "@/lib/choices";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface TopicProps {
  icon: LucideIcon;
  title: string;
  count: number;
  /** Where all of it is. */
  href: string;
  children: ReactNode;
}

/** One topic of an overview, in a frame of its own, so that it is clear what belongs together. */
export function Topic({ icon: Icon, title, count, href, children }: TopicProps) {
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card text-sm"
    >
      <header className="flex min-h-12 flex-wrap items-center gap-x-2 px-4 py-1.5">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="wrap-anywhere font-medium text-base">{title}</h2>
        {count > 0 && <span className="text-muted-foreground tabular-nums">{count}</span>}
        <a
          href={href}
          className="ml-auto shrink-0 text-muted-foreground hover:text-foreground hover:underline"
        >
          {t("Show all")}
        </a>
      </header>
      <div className="flex flex-col border-t">{children}</div>
    </section>
  );
}

interface TopicPartProps {
  title: string;
  icon?: LucideIcon;
  tone?: Tone;
  count?: number;
  children: ReactNode;
}

/** A part of a topic, below a line of its own like the head of a table. */
export function TopicPart({ title, icon: Icon, tone, count, children }: TopicPartProps) {
  return (
    <div className="flex flex-col not-first:border-t">
      <h3
        className={cn(
          "flex h-8 items-center gap-1.5 border-b bg-muted/60 px-4 font-medium text-muted-foreground text-xs",
          tone && textTones[tone],
        )}
      >
        {Icon && <Icon aria-hidden="true" className="size-3.5" />}
        {title}
        {count !== undefined && (
          <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
        )}
      </h3>
      {children}
    </div>
  );
}
