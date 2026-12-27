import type { ReactNode, Ref } from "react";

/**
 * Around tabs that may have too little room: they can be moved sideways, and never up or down. As high as a finger needs, because
 * what can be hit is larger than what people see, and would make it scroll that way too.
 */
export const Sideways = ({ ref, children }: { ref?: Ref<HTMLDivElement>; children: ReactNode }) => (
  <div
    ref={ref}
    className="no-scrollbar -my-1.5 min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain py-1.5"
  >
    {children}
  </div>
);
