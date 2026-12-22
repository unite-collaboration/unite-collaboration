import type { IncomingHttpHeaders } from "node:http";

export const SESSION_COOKIE = "unite_session";

/** Browsers keep files that were opened for a day. Whoever is signed out should not find them there. */
export const FORGET_CACHE = { "clear-site-data": '"cache"' };

/**
 * Whether another website sends this. Browsers say so in a header that pages cannot change. `SameSite`
 * keeps the cookie away from strangers, but not from other subdomains.
 */
export const isFromElsewhere = ({ "sec-fetch-site": site }: IncomingHttpHeaders) =>
  site === "cross-site" || site === "same-site";

/** Browsers send the token as a cookie, agents and scripts as a bearer token. */
export function readToken(headers: IncomingHttpHeaders): string | undefined {
  const bearer = headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (bearer) return bearer;
  for (const pair of headers.cookie?.split(";") ?? []) {
    const [name, value] = pair.trim().split("=");
    if (name === SESSION_COOKIE) return value;
  }
  return undefined;
}
