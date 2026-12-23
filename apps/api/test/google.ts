import { createHash, randomUUID } from "node:crypto";
import { vi } from "vitest";

export interface GoogleUser {
  sub: string;
  email: string;
  name?: string | undefined;
  picture?: string | undefined;
  /** Only accounts of a company have one. */
  hd?: string | undefined;
  email_verified?: boolean;
}

/**
 * Stands in for Google. It checks what the real one checks, and like it gives lasting access only once, until
 * somebody is asked again.
 */
export function startGoogle() {
  const codes = new Map<string, { user: GoogleUser; query: URLSearchParams; granted: string[] }>();
  const agreed = new Set<string>();
  const refreshTokens = new Map<string, string>();
  const revoked: string[] = [];
  /** Changes what is in the next ID token. */
  let forge: Record<string, unknown> = {};
  let isDown = false;

  const shown = new Map<string, { image: Buffer; asked: number }>();

  const answer = (status: number, body: object) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  function token(input: URLSearchParams) {
    const code = input.get("code") ?? "";
    const found = codes.get(code);
    const verifier = input.get("code_verifier") ?? "";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    if (input.get("client_secret") !== process.env.GOOGLE_CLIENT_SECRET) {
      return answer(401, { error: "invalid_client" });
    }
    if (
      !found ||
      found.query.get("code_challenge") !== challenge ||
      found.query.get("redirect_uri") !== input.get("redirect_uri")
    ) {
      return answer(400, { error: "invalid_grant" });
    }
    codes.delete(code);
    const { user, query, granted } = found;
    const claims = {
      iss: "https://accounts.google.com",
      aud: query.get("client_id"),
      exp: Math.floor(Date.now() / 1_000) + 3_600,
      nonce: query.get("nonce"),
      email_verified: true,
      ...user,
      ...forge,
    };
    forge = {};
    const isFirst = !agreed.has(user.sub) || query.get("prompt") === "consent";
    agreed.add(user.sub);
    const refresh = isFirst && query.get("access_type") === "offline" ? randomUUID() : undefined;
    if (refresh) refreshTokens.set(refresh, user.sub);
    const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
    return answer(200, {
      access_token: "access",
      id_token: `${encode({ alg: "RS256" })}.${encode(claims)}.signature`,
      scope: granted.join(" "),
      ...(refresh && { refresh_token: refresh }),
    });
  }

  const real = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const picture = shown.get(url);
    if (picture) {
      picture.asked++;
      return new Response(new Uint8Array(picture.image));
    }
    if (!url.startsWith("https://oauth2.googleapis.com/")) return real(input, init);
    if (isDown) throw new TypeError("fetch failed");
    const body = init?.body as URLSearchParams;
    if (url.endsWith("/token")) return token(body);
    const given = body.get("token") ?? "";
    revoked.push(given);
    agreed.delete(refreshTokens.get(given) ?? "");
    return answer(200, {});
  });

  return {
    revoked,
    /** A picture at an address. Returns how often somebody has asked for it. */
    show(address: string, image: Buffer) {
      const picture = { image, asked: 0 };
      shown.set(address, picture);
      return () => picture.asked;
    },
    /** Somebody agrees on the page of Google. Returns where that sends their browser. */
    agree(address: string, user: GoogleUser, without: string[] = []) {
      const query = new URL(address).searchParams;
      const code = randomUUID();
      const granted = (query.get("scope") ?? "")
        .split(" ")
        .filter((scope) => !without.some((each) => scope.endsWith(each)));
      codes.set(code, { user, query, granted });
      return `session/google/callback?${new URLSearchParams({ state: query.get("state") ?? "", code })}`;
    },
    /** As if they had agreed before, such as on an earlier server. */
    remember: (user: GoogleUser) => agreed.add(user.sub),
    forgeNext(claims: Record<string, unknown>) {
      forge = claims;
    },
    fail(down: boolean) {
      isDown = down;
    },
    stop: () => vi.unstubAllGlobals(),
  };
}
