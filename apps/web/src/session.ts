import type { Actor } from "@unite/contracts";

const KEY = "unite:actor";
const ERASED_KEY = "unite:erased";

/** Who used this device last. Lets the app start without a connection; it is not a credential. */
export function rememberedActor(): Actor | null {
  const stored = localStorage.getItem(KEY);
  return stored ? (JSON.parse(stored) as Actor) : null;
}

export async function signIn(token: string): Promise<Actor> {
  const response = await fetch("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (response.status === 401) throw new Error("This token is not valid.");
  if (!response.ok) throw new Error("The server could not be reached.");
  const actor = (await response.json()) as Actor;
  localStorage.setItem(KEY, JSON.stringify(actor));
  sessionStorage.removeItem(ERASED_KEY);
  return actor;
}

/** Offline, the browser would stay signed in, so this fails instead. */
export async function signOut() {
  const response = await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
  if (!response?.ok) throw new Error("Signing out needs a connection to the server.");
}

/** After the copy on this device was removed. Loads the page again, so that nothing stays in memory. */
export function leave(actorId: string) {
  // Another tab may have been faster, and somebody else may have signed in there.
  if (rememberedActor()?.id === actorId) localStorage.removeItem(KEY);
  sessionStorage.setItem(ERASED_KEY, "true");
  location.reload();
}

/** Whether the copy on this device was removed just now, and nobody has signed in since. */
export const wasErased = () => sessionStorage.getItem(ERASED_KEY) !== null;
