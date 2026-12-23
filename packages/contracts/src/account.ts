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

/** What a person can let unite do with their Google account. They can leave out any of it. */
export const googlePermissions = ["read_mail", "read_calendars", "write_events"] as const;
export type GooglePermission = (typeof googlePermissions)[number];

export interface Account {
  email: string;
  /** What Google may be asked for. Null until they have signed in with Google for the first time. */
  permissions: GooglePermission[] | null;
  /** Whether an email follows when something in the inbox stays unopened. */
  emailAlerts: boolean;
}

export const accountSettingsSchema = z.strictObject({
  name: personNameSchema.optional(),
  emailAlerts: z.boolean().optional(),
});
export type AccountSettings = z.infer<typeof accountSettingsSchema>;

/** Where Google leads back to. After the `#`: `signed-in`, or `sign-in` with one of these. */
export const signInPages = { done: "signed-in", failed: "sign-in" } as const;
export const signInProblems = [
  /** They said no at Google. */
  "cancelled",
  /** Neither their company nor their address is in `MEMBERS`. */
  "not-a-member",
  "disabled",
  /** Another Google account belongs to this person or this address. */
  "other-account",
  /** It took too long, or was started elsewhere. */
  "expired",
  "too-many",
  "unavailable",
] as const;
export type SignInProblem = (typeof signInProblems)[number];

/** Who can join by signing in, as in `MEMBERS`. */
export interface Members {
  domains: string[];
  addresses: string[];
}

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
