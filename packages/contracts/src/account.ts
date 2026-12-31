import { z } from "zod";
import { cleanText } from "./entities.js";

/** Always in small letters: "Anna@example.org" and "anna@example.org" are the same person. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** What people are called. On one line, because it also appears in emails. */
export const personNameSchema = z
  .string()
  .overwrite((name) =>
    cleanText(name)
      .replace(/[\p{Cc}\p{Z}]+/gu, " ")
      .trim(),
  )
  .min(1)
  .max(100);

/** What unite can be read in. */
export const languages = ["en", "de"] as const;
export type Language = (typeof languages)[number];

/** A picture somebody chose for themselves, in Base64. The server makes it small and square. */
export const photoSchema = z.strictObject({ image: z.base64().max(15_000_000) });
export type Photo = z.infer<typeof photoSchema>;

/** Who can say who somebody is. `oidc` is any other that speaks OpenID Connect, such as Keycloak. */
export const providerKinds = ["google", "microsoft", "oidc"] as const;
export type ProviderKind = (typeof providerKinds)[number];

/** Where people can sign in on this server. */
export interface Provider {
  kind: ProviderKind;
  name: string;
}

export interface Account {
  email: string;
  /** With what they have signed in so far. Empty until they do for the first time. */
  providers: ProviderKind[];
  /** Whether an email follows when something in the inbox stays unopened. */
  emailAlerts: boolean;
  /** For emails and push messages. Follows what they chose in the app. */
  language: Language;
  /** Whether they chose their picture themselves. Otherwise it is the one from their provider. */
  hasOwnPhoto: boolean;
  /** Whether there is one from their provider to go back to. */
  hasProviderPhoto: boolean;
}

/** Who can join by signing in, see `MEMBERS`: whole companies, and single people. */
export interface Joining {
  domains: string[];
  addresses: string[];
}

export const accountSettingsSchema = z.strictObject({
  emailAlerts: z.boolean().optional(),
  language: z.enum(languages).optional(),
});
export type AccountSettings = z.infer<typeof accountSettingsSchema>;

/** Where the provider leads back to. After the `#`: `signed-in`, or `sign-in` with one of these. */
export const signInPages = { done: "signed-in", failed: "sign-in" } as const;
/**
 * How the apps for iOS and macOS sign in. Providers refuse to be shown inside an app, so that part happens in the browser of
 * the system. What they answer is handed over with this scheme, and only the app that asked can use it: it alone
 * has the cookie with the verifier.
 */
export const appScheme = "unite";
export const signInProblems = [
  /** They said no at the provider. */
  "cancelled",
  /** Neither their company nor their address is in `MEMBERS`. */
  "not-a-member",
  "disabled",
  /** Another account of the same provider belongs to this person or this address. */
  "other-account",
  /** Somebody with this address has signed in elsewhere so far. They have to connect this one in the settings. */
  "signs-in-elsewhere",
  /** The provider does not vouch for the address. */
  "unconfirmed-email",
  /** It took too long, or was started elsewhere. */
  "expired",
  "too-many",
  "unavailable",
] as const;
export type SignInProblem = (typeof signInProblems)[number];

/** One device where somebody is signed in. */
export interface DeviceSession {
  id: string;
  /** What the browser calls itself. */
  userAgent: string;
  createdAt: string;
  lastUsedAt: string;
  /** The one that asks. */
  current: boolean;
}
