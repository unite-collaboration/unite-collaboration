import { cn } from "@/lib/utils";

/** The u stands for the name, so there is no text next to it. */
export function Logo({ className }: { className?: string }) {
  return <img src="/logo.png" alt="unite" className={cn("shrink-0", className)} />;
}
