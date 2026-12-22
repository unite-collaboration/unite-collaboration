import { healthSchema } from "@unite/contracts";
import { useEffect, useState } from "react";

type ApiState = "checking" | "reachable" | "unreachable";

async function fetchHealth(signal: AbortSignal) {
  const response = await fetch("/api/health", { signal });
  if (!response.ok) throw new Error(`Health check failed with ${response.status}`);
  return healthSchema.parse(await response.json());
}

export function App() {
  const [api, setApi] = useState<ApiState>("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then(() => setApi("reachable"))
      .catch(() => {
        if (!controller.signal.aborted) setApi("unreachable");
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="grid min-h-dvh place-content-center gap-2 text-center">
      <h1 className="font-semibold text-2xl">unite</h1>
      <p className="text-neutral-500">API: {api}</p>
    </main>
  );
}
