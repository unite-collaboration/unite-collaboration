import type { ReactNode } from "react";

interface SectionProps {
  title: string;
  /** Behind the title, for example how many there are. */
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

/** A part of a page with a heading. */
export function Section({ title, note, action, children }: SectionProps) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3 text-sm">
      <header className="flex min-h-8 flex-wrap items-center gap-2">
        <h2 className="shrink-0 font-medium text-base">{title}</h2>
        {note && <span className="text-muted-foreground">{note}</span>}
        {action && (
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            {action}
          </div>
        )}
      </header>
      {children}
    </section>
  );
}
