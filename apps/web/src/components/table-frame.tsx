import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Around every table: an edge, and a head that stands out, so that it does not float on the page. */
export const TableFrame = ({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) => (
  <div
    className={cn(
      "w-full min-w-0 overflow-hidden rounded-2xl border bg-card **:data-[slot=table-header]:bg-muted/60 [&_[data-slot=table-body]_tr:nth-child(even)]:bg-muted/25 [&_[data-slot=table-body]_tr:hover]:bg-muted/60 [&_[data-slot=table-head]]:h-10",
      className,
    )}
  >
    {children}
  </div>
);
