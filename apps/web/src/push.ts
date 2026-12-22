import { request } from "./api";

/** On iPhones only after unite was added to the home screen. In development there is no service worker. */
export const canPush = () => "serviceWorker" in navigator && "PushManager" in window;

const manager = async () =>
  canPush() ? (await navigator.serviceWorker.getRegistration())?.pushManager : undefined;

const send = (subscription: PushSubscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return request("PUT", "push", { kind: "web", endpoint, keys });
};

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) =>
    letter.charCodeAt(0),
  );

export const isPushOn = async () => Boolean(await (await manager())?.getSubscription());

/** Has to follow a click: browsers ask for permission only then. */
export async function turnPushOn() {
  const push = await manager();
  if (!push) throw new Error("This browser cannot receive notifications here.");
  if ((await Notification.requestPermission()) !== "granted") {
    throw new Error(
      "Notifications are blocked. You can allow them in the settings of the browser.",
    );
  }
  const { publicKey } = await request<{ publicKey: string }>("GET", "push");
  // One that was made for another server would refuse the new key.
  await (await push.getSubscription())?.unsubscribe();
  const applicationServerKey = fromBase64Url(publicKey);
  await send(await push.subscribe({ userVisibleOnly: true, applicationServerKey }));
}

export async function turnPushOff() {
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
  if (!canPush()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  for (const shown of (await registration?.getNotifications()) ?? []) shown.close();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}
