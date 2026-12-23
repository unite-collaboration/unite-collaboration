import { useEffect, useRef, useState } from "react";
import { pour } from "@/lib/living-logo";

/** Whether the canvas shows the logo. As long as it does not, a picture has to. */
export function useLivingLogo() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [alive, setAlive] = useState(false);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    const decide = () => {
      stop?.();
      stop = undefined;
      setAlive(false);
      if (!calm.matches && canvas.current) stop = pour(canvas.current, setAlive);
    };
    decide();
    calm.addEventListener("change", decide);
    return () => {
      calm.removeEventListener("change", decide);
      stop?.();
    };
  }, []);

  return { canvas, alive };
}
