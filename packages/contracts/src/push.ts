import { z } from "zod";
import type { Language } from "./account.js";

const key = z
  .string()
  .regex(/^[\w-]+=*$/)
  .max(200);

/**
 * Where a device can be reached. Each kind has a channel on the server: browsers have an address, and the app for iOS and
 * macOS has the token of its device.
 */
export const pushDeviceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("web"),
    endpoint: z.url({ protocol: /^https?$/ }).max(2_000),
    keys: z.strictObject({ p256dh: key, auth: key }),
  }),
  z.strictObject({
    kind: z.literal("apple"),
    token: z.string().regex(/^[0-9a-f]{64,200}$/),
    /** Apps that somebody builds to try them out are reached through other servers of Apple. */
    environment: z.enum(["production", "development"]),
    /** Which account of the app it is for. There can be several on one device, even on the same server. */
    account: z.uuid().toLowerCase(),
  }),
]);
export type PushDevice = z.infer<typeof pushDeviceSchema>;

/** What `GET /api/push` says about the device that asks. */
export interface PushStatus {
  /** What browsers need to subscribe. */
  publicKey: string;
  /** Whether the server can reach the app through Apple. */
  apple: boolean;
  on: boolean;
}

/** What a device gets. For browsers it is encrypted, so that the push service cannot read it. Apple gets only the title. */
export interface PushMessage {
  /** The entry in the inbox, or for messages how somebody takes part in the conversation. A newer one about it replaces the older one. */
  id: string;
  title: string;
  text: string;
  /** How many entries of the inbox are open and messages unread, for the icon of the app. */
  badge: number;
  language: Language;
}

/** Somebody answers from a notification, see `POST /api/inbox/:id/reply`. */
export const inboxReplySchema = z.strictObject({ text: z.string().trim().min(1).max(10_000) });
export type InboxReply = z.infer<typeof inboxReplySchema>;
