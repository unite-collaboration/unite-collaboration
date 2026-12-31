import { createHash, randomUUID } from "node:crypto";
import { type ProviderKind, providerKinds } from "@unite/contracts";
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

interface Stand {
  issuer: string;
  secret: () => string | undefined;
  /** What only this one says about people. */
  claims: (user: GoogleUser) => object;
}
export const TENANT = "72f988bf-86f1-41af-91ab-2d7cd011db47";
export const KEYCLOAK = "https://login.example.org/realms/company";
const stands: Record<ProviderKind, Stand> = {
  google: {
    issuer: "https://accounts.google.com",
    secret: () => process.env.GOOGLE_CLIENT_SECRET,
    claims: (user) => ({ email_verified: true, ...user }),
  },
  microsoft: {
    issuer: `https://login.microsoftonline.com/${TENANT}/v2.0`,
    secret: () => process.env.MICROSOFT_CLIENT_SECRET,
    // It never says whether an address is confirmed.
    claims: ({ sub, email, name }) => ({
      sub: `of-this-app-${sub}`,
      oid: sub,
      tid: TENANT,
      acct: 0,
      email,
      name,
    }),
  },
  oidc: {
    issuer: KEYCLOAK,
    secret: () => process.env.OIDC_CLIENT_SECRET,
    claims: ({ hd: _, ...user }) => ({ email_verified: true, ...user }),
  },
};
const kindOf = (address: string) =>
  providerKinds.find((kind) => address.startsWith(stands[kind].issuer)) ?? "google";

/**
 * Stands in for Google, and for the other providers. It checks what the real ones check.
 */
export function startGoogle() {
  const codes = new Map<string, { user: GoogleUser; query: URLSearchParams; kind: ProviderKind }>();
  /** Changes what is in the next ID token. */
  let forge: Record<string, unknown> = {};
  let isDown = false;

  const shown = new Map<string, { image: Buffer; asked: number }>();

  const answer = (status: number, body: object) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  function token(kind: ProviderKind, input: URLSearchParams) {
    const code = input.get("code") ?? "";
    const found = codes.get(code);
    const verifier = input.get("code_verifier") ?? "";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    if (input.get("client_secret") !== stands[kind].secret()) {
      return answer(401, { error: "invalid_client" });
    }
    if (
      found?.kind !== kind ||
      found.query.get("code_challenge") !== challenge ||
      found.query.get("redirect_uri") !== input.get("redirect_uri")
    ) {
      return answer(400, { error: "invalid_grant" });
    }
    codes.delete(code);
    const { user, query } = found;
    const claims = {
      iss: stands[kind].issuer,
      aud: query.get("client_id"),
      iat: Math.floor(Date.now() / 1_000),
      exp: Math.floor(Date.now() / 1_000) + 3_600,
      nonce: query.get("nonce"),
      ...stands[kind].claims(user),
      ...forge,
    };
    forge = {};
    const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
    return answer(200, {
      access_token: "access",
      token_type: "Bearer",
      id_token: `${encode({ alg: "RS256" })}.${encode(claims)}.signature`,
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
    const kind = kindOf(url);
    const { issuer } = stands[kind];
    const isAboutItself = url === `${issuer}/.well-known/openid-configuration`;
    if (
      !isAboutItself &&
      ![`${issuer}/token`, "https://oauth2.googleapis.com/token"].includes(url)
    ) {
      return real(input, init);
    }
    if (isDown) throw new TypeError("fetch failed");
    if (isAboutItself) {
      return answer(200, {
        issuer,
        authorization_endpoint: `${issuer}/auth`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/keys`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
      });
    }
    return token(kind, new URLSearchParams(String(init?.body)));
  });

  return {
    /** A picture at an address. Returns how often somebody has asked for it. */
    show(address: string, image: Buffer) {
      const picture = { image, asked: 0 };
      shown.set(address, picture);
      return () => picture.asked;
    },
    /** Somebody agrees on the page of the provider. Returns where that sends their browser. */
    agree(address: string, user: GoogleUser) {
      const query = new URL(address).searchParams;
      const code = randomUUID();
      const kind = kindOf(address);
      codes.set(code, { user, query, kind });
      return `session/${kind}/callback?${new URLSearchParams({ state: query.get("state") ?? "", code })}`;
    },
    forgeNext(claims: Record<string, unknown>) {
      forge = claims;
    },
    fail(down: boolean) {
      isDown = down;
    },
    stop: () => vi.unstubAllGlobals(),
  };
}
