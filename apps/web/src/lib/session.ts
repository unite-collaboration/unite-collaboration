import type { Actor } from "@unite/contracts";
import { request } from "./api";
import { forgetPush } from "./push";
import { setTheme } from "./theme";

const KEY = "unite:actor";
const ERASED_KEY = "unite:erased";

/** Who used this device last. Lets the app start without a connection; it is not a credential. */
export function rememberedActor(): Actor | null {
  const stored = localStorage.getItem(KEY);
  return stored ? (JSON.parse(stored) as Actor) : null;
}

export function remember(actor: Actor): Actor {
  localStorage.setItem(KEY, JSON.stringify(actor));
  sessionStorage.removeItem(ERASED_KEY);
  return actor;
}

export const signIn = async (email: string, password: string) =>
  remember(await request<Actor>("POST", "session", { email, password }));

/** Offline, the browser would stay signed in, so this fails instead. */
export async function signOut() {
  const response = await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
  if (!response?.ok) throw new Error("Signing out needs a connection to the server.");
}

/** After the copy on this device was removed. Loads the page again, so that nothing stays in memory. */
export async function leave(actorId: string) {
  await forgetPush().catch(() => {});
  // Another tab may have been faster, and somebody else may have signed in there.
  if (rememberedActor()?.id === actorId) localStorage.removeItem(KEY);
  setTheme("system");
  // Whether the sidebar was open.
  // biome-ignore lint/suspicious/noDocumentCookie: the sidebar writes it the same way
  document.cookie = "sidebar_state=; path=/; max-age=0";
  sessionStorage.setItem(ERASED_KEY, "true");
  location.reload();
}

/** Whether the copy on this device was removed just now, and nobody has signed in since. */
export const wasErased = () => sessionStorage.getItem(ERASED_KEY) !== null;
