/** What the apps for iOS and macOS put into the page, see `apps/apple/Sources/Session.swift`. */
interface AppWindow {
  webkit?: { messageHandlers?: { unite?: { postMessage: (message: "accounts") => void } } };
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
