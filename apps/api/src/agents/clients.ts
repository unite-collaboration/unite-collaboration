import type { AgentProvider } from "@unite/contracts";
import { z } from "zod";
import { readOrigins } from "../origins.js";

const TIMEOUT_MS = 10_000;
const MAX_LENGTH = 20_000;

/** Whose programs may ask to come in. Nobody can register one, and the server fetches nothing from elsewhere. */
const allowedOrigins = () =>
  readOrigins(
    process.env.AGENT_CLIENT_ORIGINS || "https://claude.ai,https://chatgpt.com",
  ).origins.filter((origin) => origin.startsWith("https://"));

const documentSchema = z.object({
  client_id: z.string(),
  client_name: z.string().trim().min(1).max(100),
  redirect_uris: z.array(z.string()).min(1),
});

export interface AgentClient {
  id: string;
  name: string;
  redirectUris: string[];
}

export const isAllowedClient = (id: string) =>
  URL.canParse(id) && allowedOrigins().includes(new URL(id).origin);

/** Whose program it is. Whatever is not known works like Claude. */
export const providerOf = (clientId: string): AgentProvider =>
  new URL(clientId).hostname === "chatgpt.com" ? "chatgpt" : "claude";

/** The address of a client is its name, and what is there says where it can be sent back to. */
export async function findClient(id: string): Promise<AgentClient | undefined> {
  if (!isAllowedClient(id)) return undefined;
  const response = await fetch(id, {
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: "application/json" },
  });
  const text = await response.text();
  if (!response.ok || text.length > MAX_LENGTH) throw new Error(`${id}: ${response.status}`);
  const document = documentSchema.parse(JSON.parse(text));
  if (document.client_id !== id) return undefined;
  return { id, name: document.client_name, redirectUris: document.redirect_uris };
}

/** Programs on the computer of a person listen on whatever port is free. */
const isLoopback = ({ protocol, hostname }: URL) =>
  protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);

export function mayReturnTo({ redirectUris }: AgentClient, wanted: string): boolean {
  if (!URL.canParse(wanted)) return false;
  const url = new URL(wanted);
  if (url.protocol === "https:") return redirectUris.includes(wanted);
  if (!isLoopback(url) || url.username || url.password || url.hash) return false;
  url.port = "";
  return redirectUris.some((known) => {
    if (!URL.canParse(known)) return false;
    const allowed = new URL(known);
    allowed.port = "";
    return allowed.href === url.href;
  });
}

/** Null for the computer in front of the person. */
export function hostOf(redirectUri: string): string | null {
  const url = new URL(redirectUri);
  return isLoopback(url) ? null : url.host;
}
