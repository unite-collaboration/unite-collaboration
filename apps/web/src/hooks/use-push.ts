import { useEffect, useState } from "react";
import { canPush, isPushOn, keepPush, turnPushOff, turnPushOn } from "@/lib/push";
import { useAction } from "./use-action";

/** Whether this device gets notifications. Undefined while that is not known yet. */
export function usePush() {
  const [on, setOn] = useState<boolean>();
  const action = useAction();
  useEffect(() => {
    void isPushOn().then(setOn, () => setOn(false));
  }, []);
  return {
    possible: canPush(),
    on,
    ...action,
    toggle: () =>
      action.run(async () => {
        await (on ? turnPushOff() : turnPushOn());
        setOn(!on);
      }),
  };
}

/** Tells the server once per start where to reach this device. */
export function useKeepPush() {
  useEffect(() => void keepPush().catch(() => {}), []);
}
