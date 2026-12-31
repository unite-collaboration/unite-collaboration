import { createHash } from "node:crypto";
import { Injectable, NotFoundException } from "@nestjs/common";
import { type ProviderKind, type SignInProblem } from "@unite/contracts";
import * as openid from "openid-client";
import { z } from "zod";
import { publicUrl } from "../public-url.js";
import { members } from "./members.js";
import { googleAddresses, type Person, providerSettings, readPerson } from "./providers.js";
import { newSecret } from "./secrets.js";

const TIMEOUT_SECONDS = 15;
/** Providers change their keys and addresses once in a while. */
const FORGET_AFTER_MS = 60 * 60_000;

/** Why somebody could not sign in. They read it on the sign-in page. */
export class SignInError extends Error {
  constructor(readonly problem: SignInProblem) {
    super(problem);
  }
}

/** What the browser keeps while somebody is at the provider, to show that it is the one that went there. */
export const questionSchema = z.strictObject({
  state: z.string().min(20),
  nonce: z.string().min(20),
  verifier: z.string().min(43),
  /** Who was signed in, and wants to connect their account. Nobody else may come back. */
  actorId: z.uuid().optional(),
  /** The session this device had before, which is replaced. Only its hash. */
  previousHash: z.string().optional(),
});
export type Question = z.infer<typeof questionSchema>;

/** Marks a state that belongs to an app. No secret contains a dot. */
const APP_MARK = "app.";
/** Whether an app has asked, and not a browser. Says nothing about who sends it. */
export const isFromApp = (state = "") => state.startsWith(APP_MARK);

/** What came back with the browser. */
export interface Returned {
  code: string;
  iss?: string | undefined;
}

/** Has to be entered at the provider exactly like this. */
const returnUrl = (kind: ProviderKind) =>
  new URL(`/api/session/${kind}/callback`, publicUrl()).href;

interface AskedBy {
  /** The app for iOS or macOS, which needs the answer handed over from the browser of the system. */
  forApp?: boolean;
}

/** Talks to whoever says who people are: OpenID Connect with a code, as described for web servers. */
@Injectable()
export class SignInService {
  private readonly known = new Map<string, { config: openid.Configuration; at: number }>();

  /** Where to send the browser, and what it has to keep meanwhile. */
  async ask(
    kind: ProviderKind,
    { forApp, ...about }: Pick<Question, "actorId" | "previousHash"> & AskedBy,
    hint?: string,
  ) {
    const question: Question = {
      ...about,
      state: newSecret(forApp ? APP_MARK : ""),
      nonce: newSecret(),
      verifier: newSecret(),
    };
    const { domains, addresses } = members();
    const url = openid.buildAuthorizationUrl(await this.configOf(kind), {
      redirect_uri: returnUrl(kind),
      // Who somebody is, and nothing more: what an agent does with emails and calendars is between it and them.
      scope: "openid email profile",
      state: question.state,
      nonce: question.nonce,
      code_challenge: createHash("sha256").update(question.verifier).digest("base64url"),
      code_challenge_method: "S256",
      // Not everybody else knows this one, and some refuse what they do not know.
      ...(kind !== "oidc" && { prompt: "select_account" }),
      ...(hint && { login_hint: hint }),
      // Only helps to pick the right account. Who may join is decided afterwards.
      ...(kind === "google" &&
        domains.length === 1 &&
        !addresses.length && { hd: domains[0] as string }),
    });
    return { url: url.href, question };
  }

  /** Turns the code the provider sends back into who somebody is. */
  async exchange(kind: ProviderKind, { code, iss }: Returned, question: Question) {
    const { nonce, verifier, state } = question;
    const config = await this.configOf(kind);
    const back = new URL(returnUrl(kind));
    back.search = new URLSearchParams({ code, state, ...(iss && { iss }) }).toString();
    const answer = await openid
      .authorizationCodeGrant(config, back, {
        pkceCodeVerifier: verifier,
        expectedNonce: nonce,
        expectedState: state,
        idTokenExpected: true,
      })
      .catch((error) => {
        throw isOutdated(error) ? new SignInError("expired") : error;
      });
    const claims = answer.claims();
    if (!claims) throw new Error("There is no ID token");
    // Some say in the token only who it is, and the rest when asked.
    const more =
      kind === "oidc" && claims.email === undefined
        ? await openid.fetchUserInfo(config, answer.access_token, claims.sub)
        : {};
    const person = readPerson(kind, { ...more, ...claims });
    if (!person.email) throw new SignInError("unconfirmed-email");
    return { ...person, email: person.email, kind };
  }

  /** What the provider says about itself is asked only when somebody wants to sign in, so that it can be away meanwhile. */
  private async configOf(kind: ProviderKind): Promise<openid.Configuration> {
    const settings = providerSettings(kind);
    if (!settings) throw new NotFoundException();
    const { issuer, clientId, clientSecret } = settings;
    const execute = [openid.allowInsecureRequests];
    if (kind === "google") {
      const { signIn, api } = googleAddresses();
      const config = new openid.Configuration(
        { issuer, authorization_endpoint: signIn, token_endpoint: `${api}token` },
        clientId,
        clientSecret,
      );
      // Only the stand-in for development, which cannot be anywhere else.
      if (api.startsWith("http:")) openid.allowInsecureRequests(config);
      config.timeout = TIMEOUT_SECONDS;
      return config;
    }
    const key = JSON.stringify(settings);
    const known = this.known.get(key);
    if (known && Date.now() - known.at < FORGET_AFTER_MS) return known.config;
    const config = await openid.discovery(new URL(issuer), clientId, clientSecret, undefined, {
      timeout: TIMEOUT_SECONDS,
      ...(issuer.startsWith("http:") && { execute }),
    });
    this.known.set(key, { config, at: Date.now() });
    return config;
  }
}

export type SignedInPerson = Person & { email: string; kind: ProviderKind };

/** An old code, one that was used already, or an answer that was meant for somebody else. */
function isOutdated(error: unknown) {
  if (error instanceof openid.ResponseBodyError) return error.error === "invalid_grant";
  if (!(error instanceof openid.ClientError)) return false;
  if (error.code === "OAUTH_JWT_TIMESTAMP_CHECK_FAILED") return true;
  const { cause } = (error.cause ?? {}) as { cause?: { claim?: string } };
  return ["aud", "nonce"].includes(cause?.claim ?? "");
}
