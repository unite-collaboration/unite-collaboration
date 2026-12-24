import { useEffect, useRef, useState } from "react";
import { isInApp, notifications } from "@/lib/app";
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
  // Pressing the switch also gives the window its focus. What was asked before must not undo what was chosen.
  const latest = useRef(0);
  const decide = (state: PushState) => {
    latest.current++;
    setOn(state);
  };
  useEffect(() => {
    const look = () => {
      const own = ++latest.current;
      const answer = (state: PushState) => own === latest.current && setOn(state);
      void pushState().then(answer, () => answer(false));
    };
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
        if (!on || on === "blocked") return decide(await turnPushOn());
        await turnPushOff();
        decide(false);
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
    // The app knows better which account somebody is looking at, see `Notifications.swift`.
    if (!before || (!isInApp() && document.hasFocus()) || !showsWhileOpen()) return;
    for (const { id, at, by, reason, title, text } of items) {
      if (before.has(`${id} ${at}`)) continue;
      void notifyHere({ id, title: `${by?.name ?? ""} ${reason} ${title}`.trim(), text });
    }
  }, [items]);
}
