import { cn } from "@/lib/utils";

/** The u alone. The name is always next to it, so it says nothing to a screen reader. */
export function Logo({ className }: { className?: string }) {
  return <img src="/logo.png" alt="" className={cn("shrink-0", className)} />;
}
