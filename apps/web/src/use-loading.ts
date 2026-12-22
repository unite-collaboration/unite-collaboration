import { useState } from "react";
import { useSync } from "./use-sync";

/**
 * How far loading the workspace is. `isFirst` as long as there was nothing complete to show since the
 * app was opened: later, a page somebody is working in must not disappear.
 */
export function useLoading() {
  const { loading } = useSync();
  const [isFirst, setIsFirst] = useState(loading !== undefined);
  if (isFirst && !loading) setIsFirst(false);
  return { loading, isFirst };
}
