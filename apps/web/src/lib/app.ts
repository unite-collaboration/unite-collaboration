import type { PushDevice } from "@unite/contracts";

/** What the system says about notifications of the app. */
export interface AppNotifications {
  permission: "granted" | "denied" | "undecided";
  /** Only if Apple can wake the app up. */
  device?: Extract<PushDevice, { kind: "apple" }>;
}
type AboutNotifications =
  | { do: "state" | "allow" | "settings" | "forget" }
  | { do: "show"; id: string; title: string; text: string };

/** What the apps for iOS and macOS put into the page, see `apps/apple/Sources/Session.swift`. */
interface AppWindow {
  webkit?: {
    messageHandlers?: {
      unite?: { postMessage: (message: "accounts" | "drag") => void };
      uniteNotifications?: {
        postMessage: (message: AboutNotifications) => Promise<AppNotifications>;
      };
    };
  };
}

const app = () => (globalThis as AppWindow).webkit?.messageHandlers?.unite;

export const isInApp = () => app() !== undefined;

/** The app exists for the devices of Apple only. A browser does not say whether it is installed. */
export const canOpenApp = () => !isInApp() && /Mac OS/.test(navigator.userAgent);

/** This page in the app: the same address with `unite` in front, see `DeepLink.swift`. */
export const appLink = () => location.href.replace(/^https?:/, "unite:");

/**
 * Shows the servers and accounts on this device. The app does that by itself: no server should learn which others
 * somebody uses.
 */
export const showAccounts = () => app()?.postMessage("accounts");

/** Asks the app to do something about its notifications, and says how things are afterwards. */
export async function notifications(message: AboutNotifications): Promise<AppNotifications> {
  const handler = (globalThis as AppWindow).webkit?.messageHandlers?.uniteNotifications;
  return (await handler?.postMessage(message)) ?? { permission: "denied" };
}

const TITLE_BAR = 28;
const PRESSABLE =
  'a, button, input, textarea, select, [contenteditable], [role="button"], [role="group"], [role^="menuitem"], [role="option"]';

/**
 * In the app for macOS the page goes up to the top of its window, so what is there moves the window: the same places as in
 * `index.css`, and a strip at the top of every other page. WebKit does not know `app-region`.
 */
export function moveWindowByTop() {
  addEventListener("mousedown", (event) => {
    if (document.documentElement.dataset.titlebar !== "app" || event.button !== 0) return;
    const at = event.target as Element;
    const isTop =
      event.clientY < TITLE_BAR || at.closest('.app-drag, [data-slot="sidebar-header"]') !== null;
    if (!isTop || at.closest(PRESSABLE)) return;
    event.preventDefault();
    app()?.postMessage("drag");
  });
}
