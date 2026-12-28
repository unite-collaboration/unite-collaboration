import type { IncomingHttpHeaders } from "node:http";
import { publicUrl } from "../public-url.js";

export const SESSION_COOKIE = "unite_session";

/** Browsers keep files that were opened for a day. Whoever is signed out should not find them there. */
export const FORGET_CACHE = { "clear-site-data": '"cache"' };

/**
 * Whether another website sends this. Browsers say so in headers that pages cannot change. `SameSite` keeps
 * the cookie away from strangers, but not from other subdomains.
 */
export function isFromElsewhere(headers: IncomingHttpHeaders): boolean {
  const { "sec-fetch-site": site, origin } = headers;
  if (site) return site === "cross-site" || site === "same-site";
  // Not every browser says it, and none does without HTTPS. Only a cookie comes along by itself: whoever sends a token
  // of their own, such as Claude, may come from anywhere.
  if (!origin || !headers.cookie?.includes(`${SESSION_COOKIE}=`)) return false;
  if (origin === publicUrl().origin) return false;
  // A proxy may have changed the host. No page can send the other header here without asking first.
  const hosts = [headers.host, headers["x-forwarded-host"]].flat().join().split(",");
  return !URL.canParse(origin) || !hosts.some((host) => host.trim() === new URL(origin).host);
}

/** Browsers send the token as a cookie, agents and scripts as a bearer token. */
export const readToken = (headers: IncomingHttpHeaders): string | undefined =>
  headers.authorization?.match(/^Bearer (\S+)$/i)?.[1] ?? readCookie(headers, SESSION_COOKIE);

export function readCookie({ cookie }: IncomingHttpHeaders, wanted: string): string | undefined {
  for (const pair of cookie?.split(";") ?? []) {
    const [name, value] = pair.trim().split("=");
    if (name === wanted) return value;
  }
  return undefined;
}
