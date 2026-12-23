import { useLivingLogo } from "@/hooks/use-living-logo";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

/** The logo as a glass with liquid in it, which sways and has bubbles. Begins as the still one. */
export function LivingLogo({ className }: { className?: string }) {
  const { canvas, alive } = useLivingLogo();
  return (
    <span className={cn("relative block shrink-0", className)}>
      {/* Stays for screen readers, and in sight until the canvas covers it. */}
      <Logo className={cn("size-full drop-shadow-xl", alive && "opacity-0 delay-300")} />
      {/* Larger by the space for the shadow, see SHOWN, and on whole pixels, so that it stays crisp. */}
      <canvas
        ref={canvas}
        className={cn(
          "pointer-events-none absolute top-[-18.75%] left-[-18.75%] size-[137.5%] max-w-none opacity-0",
          alive && "opacity-100 transition-opacity duration-300",
        )}
      />
    </span>
  );
}
