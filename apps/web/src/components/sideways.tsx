import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

interface SidewaysProps {
  ref?: Ref<HTMLDivElement>;
  /** Fades out on the right. What is inside needs that much room behind it. */
  fades?: boolean;
  children: ReactNode;
}

/**
 * Around what may have too little room, such as tabs: it can be moved sideways, and never up or down. As high as a finger needs,
 * because what can be hit is larger than what people see, and would make it scroll that way too.
 */
export const Sideways = ({ ref, fades, children }: SidewaysProps) => (
  <div
    ref={ref}
    className={cn(
      // `relative`, or what is only for screen readers inside would make the whole page wider.
      "no-scrollbar relative -my-1.5 min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain py-1.5",
      fades && "mask-r-from-[calc(100%-0.75rem)]",
    )}
  >
    {children}
  </div>
);
