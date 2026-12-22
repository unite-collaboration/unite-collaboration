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

export const MIN_PASSWORD_LENGTH = 12;
/** For a password that somebody chooses. Which characters are in it is up to them. */
export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`)
  .max(200);
/** For one that somebody claims to have. */
const givenPassword = z.string().min(1).max(200);
/** What is in a link from an email. */
const secret = z.string().min(20).max(200);

/** Why a password would be tried first by somebody who knows the person, or undefined if it is fine. */
export function weaknessOf(password: string, about: readonly string[]): string | undefined {
  const text = password.toLowerCase();
  if (new Set(text).size < 5) return "Use more different characters";
  // Such as "abcdefgh" or "1234567890", also with something behind it.
  const steps = [...text].filter((letter, index) => {
    const step = Math.abs(letter.charCodeAt(0) - text.charCodeAt(index - 1));
    return index > 0 && (step <= 1 || step === 9);
  });
  if (steps.length > text.length / 2) return "This is too easy to guess";
  const rest = about
    .flatMap((each) => [each, ...each.split(/[\s@.]+/)])
    .map((each) => each.toLowerCase())
    .filter((each) => each.length > 2)
    .sort((a, b) => b.length - a.length)
    .concat("password", "passwort", "unite", "qwertz", "qwerty")
    .reduce((left, known) => left.replaceAll(known, ""), text);
  // What is left has to be a secret of its own. A letter is worth more than a digit.
  const letters = rest.match(/\p{L}/gu)?.length ?? 0;
  return rest.length + letters < 16
    ? "This is too easy to guess. Do not build it from your name or email address"
    : undefined;
}

const encoded = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[\w-]+$/);
const credential = {
  id: encoded(1_400),
  rawId: encoded(1_400),
  type: z.literal("public-key"),
  // Nothing here depends on extensions.
  clientExtensionResults: z.object({}),
};
/** What the browser returns when it has made a passkey. */
export const newPasskeySchema = z.object({
  ...credential,
  response: z.object({
    clientDataJSON: encoded(5_000),
    attestationObject: encoded(20_000),
    transports: z.array(z.string().max(30)).max(10).optional(),
  }),
});
export type NewPasskey = z.infer<typeof newPasskeySchema>;
/** What it returns when somebody has used one. */
export const usedPasskeySchema = z.object({
  ...credential,
  response: z.object({
    clientDataJSON: encoded(5_000),
    authenticatorData: encoded(5_000),
    signature: encoded(5_000),
    userHandle: encoded(100).optional(),
  }),
});
export type UsedPasskey = z.infer<typeof usedPasskeySchema>;

const hasOne = ({ password, passkey }: { password?: unknown; passkey?: unknown }) =>
  (password === undefined) !== (passkey === undefined);
const ONE = "Either a password or a passkey";

/** Shows that whoever is signed in here is there in person, before something important changes. */
export const proofSchema = z
  .strictObject({ password: givenPassword.optional(), passkey: usedPasskeySchema.optional() })
  .refine(hasOne, ONE);
export type Proof = z.infer<typeof proofSchema>;

/** A passkey of somebody. The secret part never leaves their device or password manager. */
export interface Passkey {
  id: string;
  /** The browser it was made with. */
  userAgent: string;
  /** Whether it is also on their other devices, such as through iCloud or a password manager. */
  synced: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export const signInSchema = z.strictObject({ email: emailSchema, password: givenPassword });
export type SignIn = z.infer<typeof signInSchema>;

export interface Account {
  email: string;
  /** Nobody needs one who has a passkey. */
  hasPassword: boolean;
  passkeys: Passkey[];
  /** The new address, as long as it has not been confirmed. */
  pendingEmail: string | null;
  /** Whether an email follows when something in the inbox stays unopened. */
  emailAlerts: boolean;
}

export const accountSettingsSchema = z.strictObject({
  name: personNameSchema.optional(),
  emailAlerts: z.boolean().optional(),
});
export type AccountSettings = z.infer<typeof accountSettingsSchema>;

export const passkeySignInSchema = z.strictObject({ passkey: usedPasskeySchema });
export const addPasskeySchema = z.strictObject({ passkey: newPasskeySchema });
export const proveSchema = z.strictObject({ proof: proofSchema });
export const changePasswordSchema = z.strictObject({
  proof: proofSchema,
  newPassword: newPasswordSchema,
});
export const changeEmailSchema = z.strictObject({
  proof: proofSchema,
  email: emailSchema,
});
export const forgotPasswordSchema = z.strictObject({ email: emailSchema });
const newWayIn = { password: newPasswordSchema.optional(), passkey: newPasskeySchema.optional() };
export type NewWayIn = { password?: string | undefined; passkey?: NewPasskey | undefined };
export const resetSchema = z.strictObject({ token: secret, ...newWayIn }).refine(hasOne, ONE);
export const linkSchema = z.strictObject({ token: secret });

/** One device where somebody is signed in, or was until they got a new password. */
export interface DeviceSession {
  id: string;
  /** What the browser calls itself. */
  userAgent: string;
  createdAt: string;
  lastUsedAt: string;
  /** The one that asks. */
  current: boolean;
  /** It cannot do anything any more, but still has its copy of the workspace. */
  signedOut: boolean;
}

export const inviteSchema = z.strictObject({ email: emailSchema, name: personNameSchema });
export type Invite = z.infer<typeof inviteSchema>;

export interface Invitation {
  id: string;
  email: string;
  name: string;
  /** Actor who invited them. Null if it was done on the server. */
  invitedBy: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface InvitationSent extends Invitation {
  /** False if the email could not be sent. The invitation is there anyway and can be sent again. */
  sent: boolean;
  /** Only if this server cannot send emails: to be handed over in person. */
  link?: string;
}

/** What somebody sees who opens an invitation. */
export interface InvitationDetails {
  email: string;
  name: string;
  invitedBy: string | null;
}

export const acceptInvitationSchema = z
  .strictObject({ token: secret, name: personNameSchema, ...newWayIn })
  .refine(hasOne, ONE);
/** Before a passkey is made. The name is shown when it is used. */
export const joinWithPasskeySchema = z.strictObject({ token: secret, name: personNameSchema });
export type AcceptInvitation = z.infer<typeof acceptInvitationSchema>;

/** Where the links in emails lead. After the `#`, so that no server on the way ever logs them. */
export const linkPages = {
  invitation: "invitation",
  resetPassword: "reset-password",
  confirmPassword: "confirm-password",
  confirmEmail: "confirm-email",
} as const;
