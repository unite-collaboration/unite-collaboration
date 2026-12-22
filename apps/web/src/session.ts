import type { Actor } from "@unite/contracts";

const KEY = "unite:actor";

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
  return actor;
}
