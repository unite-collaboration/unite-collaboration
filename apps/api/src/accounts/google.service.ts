import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { emailSchema, type SignInProblem } from "@unite/contracts";
import { z } from "zod";
import { publicUrl } from "../public-url.js";
import { members } from "./members.js";
import { newSecret } from "./secrets.js";

const TIMEOUT_MS = 15_000;

/** Why somebody could not sign in. They read it on the sign-in page. */
export class SignInError extends Error {
  constructor(readonly problem: SignInProblem) {
    super(problem);
  }
}

/** What the browser keeps while somebody is at Google, to show that it is the one that went there. */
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

/** Somebody, as Google knows them. */
export interface GoogleAccount {
  id: string;
  email: string;
  name: string | undefined;
  /** Address of their picture. */
  picture?: string | undefined;
  /** The domain of the company whose Google Workspace this account belongs to. */
  company: string | undefined;
}

export function googleClient() {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET have to be set");
  // The id is in the address when somebody signs in, so the secret would be public.
  if (id.startsWith("GOCSPX-") || secret.endsWith(".apps.googleusercontent.com")) {
    throw new Error(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are mixed up. The id ends with .apps.googleusercontent.com",
    );
  }
  return { id, secret };
}

const isLocal = ({ hostname }: URL) => ["localhost", "127.0.0.1"].includes(hostname);

/**
 * Where Google is. For development, `GOOGLE_STAND_IN` names a server that lets anybody in as anybody, see
 * `dev/google.ts`. An installation for others must never start with it.
 */
export function googleAddresses() {
  const standIn = process.env.GOOGLE_STAND_IN;
  if (!standIn) {
    return {
      signIn: "https://accounts.google.com/o/oauth2/v2/auth",
      api: "https://oauth2.googleapis.com/",
      /** Only the stand-in has one place for them. */
      pictures: undefined,
    };
  }
  const isDevelopment = process.env.NODE_ENV !== "production";
  if (!isDevelopment || !isLocal(publicUrl()) || !isLocal(new URL(standIn))) {
    throw new Error("GOOGLE_STAND_IN is only for development on your own computer");
  }
  const { href, origin } = new URL("/", standIn);
  return {
    signIn: new URL("/auth", standIn).href,
    api: href,
    pictures: origin,
  };
}

/** Has to be entered at Google exactly like this. */
const returnUrl = () => new URL("/api/session/google/callback", publicUrl()).href;

const answerSchema = z.object({ id_token: z.string() });
const claimsSchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(255),
  email: emailSchema,
  email_verified: z.literal(true),
  name: z.string().optional(),
  picture: z.string().optional(),
  hd: z.string().toLowerCase().optional(),
});

interface AskedBy {
  /** The app for iOS or macOS, which needs the answer handed over from the browser of the system. */
  forApp?: boolean;
}

/** Talks to Google: OpenID Connect with a code, as described for web servers. */
@Injectable()
export class GoogleService {
  /** Where to send the browser, and what it has to keep meanwhile. */
  ask({ forApp, ...about }: Pick<Question, "actorId" | "previousHash"> & AskedBy, hint?: string) {
    const question: Question = {
      ...about,
      state: newSecret(forApp ? APP_MARK : ""),
      nonce: newSecret(),
      verifier: newSecret(),
    };
    const { domains, addresses } = members();
    const url = new URL(googleAddresses().signIn);
    url.search = new URLSearchParams({
      client_id: googleClient().id,
      redirect_uri: returnUrl(),
      response_type: "code",
      // Who somebody is, and nothing more: what Claude does with emails and calendars is between it and them.
      scope: "openid email profile",
      state: question.state,
      nonce: question.nonce,
      code_challenge: createHash("sha256").update(question.verifier).digest("base64url"),
      code_challenge_method: "S256",
      prompt: "select_account",
      ...(hint && { login_hint: hint }),
      // Only helps to pick the right account. Who may join is decided afterwards.
      ...(domains.length === 1 && !addresses.length && { hd: domains[0] }),
    }).toString();
    return { url: url.href, question };
  }

  /** Turns the code Google sends back into who somebody is. */
  async exchange(code: string, { nonce, verifier }: Question): Promise<GoogleAccount> {
    const { id, secret } = googleClient();
    const response = await askForToken({
      grant_type: "authorization_code",
      client_id: id,
      client_secret: secret,
      redirect_uri: returnUrl(),
      code,
      code_verifier: verifier,
    });
    if (!response.ok) {
      const { error } = (await response.json().catch(() => ({}))) as { error?: string };
      // An old code, or one that was used already.
      if (error === "invalid_grant") throw new SignInError("expired");
      throw new Error(`Google refused to sign somebody in: ${error ?? response.status}`);
    }
    const answer = answerSchema.parse(await response.json());
    // It comes from Google itself over an encrypted connection, so there is no need to check its signature.
    const claims = claimsSchema.parse(
      JSON.parse(Buffer.from(answer.id_token.split(".")[1] ?? "", "base64url").toString()),
    );
    if (claims.aud !== id || claims.nonce !== nonce || claims.exp * 1_000 < Date.now()) {
      throw new SignInError("expired");
    }
    return {
      id: claims.sub,
      email: claims.email,
      name: claims.name,
      picture: claims.picture,
      company: claims.hd,
    };
  }
}

const askForToken = (input: Record<string, string>) =>
  fetch(`${googleAddresses().api}token`, {
    method: "POST",
    body: new URLSearchParams(input),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
