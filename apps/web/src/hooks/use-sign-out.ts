import { useState } from "react";
import { signOut } from "@/lib/session";
import { useClient } from "./use-sync";

/** Asks first: `unsent` is what would be lost, and is there as long as the question is open. */
export function useSignOut() {
  const client = useClient();
  const [unsent, setUnsent] = useState<{ changes: number; files: number }>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setProblem(undefined);
    try {
      await signOut();
      await client.removeCopy();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  }

  return {
    unsent,
    problem,
    busy,
    ask: async () => {
      setProblem(undefined);
      setUnsent(await client.unsent());
    },
    cancel: () => setUnsent(undefined),
    confirm,
  };
}
