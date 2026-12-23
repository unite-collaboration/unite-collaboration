import { useEffect, useState } from "react";
import { useSync } from "./use-sync";

/** With a connection too bad for an answer, the copy on this device is shown after this long. */
const PATIENCE_MS = 2_000;

/**
 * Whether to wait before showing anything, because the server has not said yet if this person is still
 * signed in. Otherwise the workspace would flash up before the page to sign in.
 */
export function useChecking() {
  const { isChecking } = useSync();
  const [isPatient, setIsPatient] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setIsPatient(false), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  return isChecking && isPatient && navigator.onLine;
}
