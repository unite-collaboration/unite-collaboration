import type { IncomingHttpHeaders } from "node:http";

export const SESSION_COOKIE = "unite_session";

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
