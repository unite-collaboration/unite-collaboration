import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type Tone, textTones } from "@/lib/choices";
import { cn } from "@/lib/utils";

interface NoteProps {
  icon: LucideIcon;
  tone: Tone;
  action?: ReactNode;
  children: ReactNode;
}

/** Something about a record that everybody should see before they read on. */
export const Note = ({ icon: Icon, tone, action, children }: NoteProps) => (
  <div
    role="note"
    className="flex flex-wrap items-center gap-3 rounded-2xl border bg-muted/40 px-4 py-3 text-sm"
  >
    <Icon aria-hidden="true" className={cn("size-4 shrink-0", textTones[tone])} />
    <div className="wrap-anywhere min-w-40 flex-1">{children}</div>
    {action}
  </div>
);
