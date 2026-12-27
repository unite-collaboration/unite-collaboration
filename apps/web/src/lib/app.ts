import type { EntityType, PushDevice } from "@unite/contracts";

/** What the system says about notifications of the app. */
export interface AppNotifications {
  permission: "granted" | "denied" | "undecided";
  /** Only if Apple can wake the app up. */
  device?: Extract<PushDevice, { kind: "apple" }>;
}
type AboutNotifications =
  | { do: "state" | "allow" | "settings" | "forget" }
  | { do: "badge"; count: number }
  | { do: "show"; id: string; title: string; text: string };

/** What the apps for iOS and macOS put into the page, see `apps/apple/Sources/Session.swift`. */
interface AppWindow {
  webkit?: {
    messageHandlers?: {
      unite?: { postMessage: (message: "accounts" | "drag" | "press") => void };
      /** Only in the app for iOS. */
      uniteTabs?: { postMessage: (state: string) => void };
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

const appTabs = () => (globalThis as AppWindow).webkit?.messageHandlers?.uniteTabs;

/** Whether the app shows the tabs of a phone by itself. */
export const hasTabsInApp = () => appTabs() !== undefined;
export function tellTabs(state: string) {
  appTabs()?.postMessage(state);
}

/** Somebody has chosen one of them. */
export function onTabInApp(open: (place: string) => void) {
  const listen = (event: Event) => open((event as CustomEvent<string>).detail);
  addEventListener("unite:tab", listen);
  return () => removeEventListener("unite:tab", listen);
}

/** What the menus of the app can ask for, see `Commands.swift`. */
export type AppCommand = "search" | "sidebar" | "record" | `new:${EntityType}`;

/** It may have come before the page was ready. */
export function onCommandInApp(run: (command: AppCommand) => void) {
  const page = globalThis as { uniteCommand?: AppCommand | undefined };
  const listen = () => {
    const command = page.uniteCommand;
    page.uniteCommand = undefined;
    if (command) run(command);
  };
  listen();
  addEventListener("unite:command", listen);
  return () => removeEventListener("unite:command", listen);
}

/** On a Mac the app has windows for that, and elsewhere there are tabs. An app on an iPad has neither. */
export const canOpenWindows = () => !isInApp() || navigator.maxTouchPoints === 0;

/** Lets somebody feel that a finger rested long enough. */
export const feelPress = () => app()?.postMessage("press");

/** Asks the app to do something about its notifications, and says how things are afterwards. */
export async function notifications(message: AboutNotifications): Promise<AppNotifications> {
  const handler = (globalThis as AppWindow).webkit?.messageHandlers?.uniteNotifications;
  return (await handler?.postMessage(message)) ?? { permission: "denied" };
}

const TITLE_BAR = 52;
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
