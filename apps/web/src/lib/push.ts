import { request } from "./api";
import { t } from "./i18n";
import { navigate } from "./route";

const OPEN_KEY = "unite:notify-while-open";

/** On iPhones only after unite was added to the home screen. In development there is no service worker. */
export const canPush = () => "serviceWorker" in navigator && "PushManager" in window;

const manager = async () =>
  // A worker that is still being installed cannot subscribe yet.
  canPush() && (await navigator.serviceWorker.getRegistration())
    ? (await navigator.serviceWorker.ready).pushManager
    : undefined;

const send = (subscription: PushSubscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return request("PUT", "push", { kind: "web", endpoint, keys });
};

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) =>
    letter.charCodeAt(0),
  );

/**
 * How this device gets notifications: `true` always, `"open"` only while unite is open, because the browser
 * has no service that could wake it up.
 */
export type PushState = boolean | "open";

export async function pushState(): Promise<PushState> {
  if (await (await manager())?.getSubscription()) return true;
  return showsWhileOpen() ? "open" : false;
}

/** Brave turns off the service of Google that delivers messages, until somebody allows it. */
export const isBrave = () => "brave" in navigator;
export const braveHint = () =>
  t(
    "In Brave, turn on “Use Google services for push messaging” under brave://settings/privacy, start the browser again and switch this off and on.",
  );

export const showsWhileOpen = () =>
  localStorage.getItem(OPEN_KEY) !== null && Notification.permission === "granted";

/** Has to follow a click: browsers ask for permission only then. */
export async function turnPushOn(): Promise<PushState> {
  if (!canPush()) throw new Error(t("This browser cannot receive notifications here."));
  if ((await Notification.requestPermission()) !== "granted") {
    throw new Error(
      t("Notifications are blocked. You can allow them in the settings of the browser."),
    );
  }
  try {
    await subscribe();
    localStorage.removeItem(OPEN_KEY);
    return true;
  } catch (error) {
    // The browser could not reach its push service, or has none. This is no reason to do without.
    if (!(error instanceof DOMException)) throw error;
    localStorage.setItem(OPEN_KEY, "true");
    return "open";
  }
}

async function subscribe() {
  const push = await manager();
  // Only in development: there is no service worker.
  if (!push) throw new DOMException("No service worker", "NotSupportedError");
  const { publicKey } = await request<{ publicKey: string }>("GET", "push");
  // One that was made for another server would refuse the new key.
  await (await push.getSubscription())?.unsubscribe();
  const options = { userVisibleOnly: true, applicationServerKey: fromBase64Url(publicKey) };
  const subscription = await push.subscribe(options).catch(async () => {
    // Right after the browser has started, the service is sometimes not there yet.
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    return push.subscribe(options);
  });
  await send(subscription);
}

/** For something new in the inbox while unite is open, but not looked at. */
export async function notifyHere(message: { id: string; title: string; text: string }) {
  const registration = await navigator.serviceWorker.getRegistration();
  const options = { body: message.text, tag: message.id, data: { id: message.id } };
  if (registration) return registration.showNotification(message.title, options);
  const shown = new Notification(message.title, options);
  shown.onclick = () => {
    window.focus();
    navigate(`/inbox/${message.id}`);
    shown.close();
  };
}

export async function turnPushOff() {
  localStorage.removeItem(OPEN_KEY);
  await (await (await manager())?.getSubscription())?.unsubscribe();
  await request("DELETE", "push");
}

/** After signing in again, or if the browser has changed the address, the server has to know. */
export async function keepPush() {
  const subscription = await (await manager())?.getSubscription();
  if (subscription) await send(subscription);
}

/** Part of removing the copy on this device: what was shown says what is in the workspace. */
export async function forgetPush() {
  localStorage.removeItem(OPEN_KEY);
  if (!canPush()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  for (const shown of (await registration?.getNotifications()) ?? []) shown.close();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}
