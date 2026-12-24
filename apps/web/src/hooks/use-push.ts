import { useEffect, useRef, useState } from "react";
import { notifications } from "@/lib/app";
import {
  canPush,
  keepPush,
  notifyHere,
  type PushState,
  pushState,
  showsWhileOpen,
  turnPushOff,
  turnPushOn,
} from "@/lib/push";
import { useAction } from "./use-action";
import { useInbox } from "./use-inbox";

/** Whether this device gets notifications. Undefined while that is not known yet. */
export function usePush() {
  const [on, setOn] = useState<PushState>();
  const action = useAction();
  useEffect(() => {
    const look = () => void pushState().then(setOn, () => setOn(false));
    look();
    // They may come back from the settings of the system.
    addEventListener("focus", look);
    return () => removeEventListener("focus", look);
  }, []);
  return {
    possible: canPush(),
    on,
    ...action,
    toggle: () =>
      action.run(async () => {
        if (!on || on === "blocked") return void setOn(await turnPushOn());
        await turnPushOff();
        setOn(false);
      }),
    openSettings: () => void notifications({ do: "settings" }),
  };
}

/** Tells the server once per start where to reach this device. */
export function useKeepPush() {
  useEffect(() => void keepPush().catch(() => {}), []);
}

/** Where the browser cannot be woken up, unite says what is new itself, as long as it is open. */
export function useNotifyWhileOpen() {
  const { items } = useInbox();
  const known = useRef<Set<string>>(undefined);
  useEffect(() => {
    const before = known.current;
    known.current = new Set(items.map(({ id, at }) => `${id} ${at}`));
    if (!before || document.hasFocus() || !showsWhileOpen()) return;
    for (const { id, at, by, reason, title, text } of items) {
      if (before.has(`${id} ${at}`)) continue;
      void notifyHere({ id, title: `${by?.name ?? ""} ${reason} ${title}`.trim(), text });
    }
  }, [items]);
}
