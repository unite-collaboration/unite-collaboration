import { useCallback, useState } from "react";

/** Runs one action at a time and says how it went. An action can return what to say. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean }>();

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(undefined);
    try {
      const text = await action();
      if (typeof text === "string") setMessage({ text, failed: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), failed: true });
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, message, run };
}

export type Action = ReturnType<typeof useAction>;
