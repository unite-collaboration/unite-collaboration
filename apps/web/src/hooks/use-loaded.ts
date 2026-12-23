import { useCallback, useEffect, useState } from "react";
import type { Action } from "./use-action";

/** Something from the server that is loaded once, and again after a change. */
export function useLoaded<T>(load: () => Promise<T>, { run }: Pick<Action, "run">) {
  const [value, setValue] = useState<T>();
  const reload = useCallback(async () => setValue(await load()), [load]);
  useEffect(() => void run(reload), [run, reload]);
  return [value, reload] as const;
}
