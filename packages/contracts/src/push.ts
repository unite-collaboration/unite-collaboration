import { z } from "zod";

const key = z
  .string()
  .regex(/^[\w-]+=*$/)
  .max(200);

/**
 * Where a device can be reached. Each kind has a channel on the server. Apps for Apple's systems will be
 * another kind, with the token of the device instead of an address.
 */
export const pushDeviceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("web"),
    endpoint: z.url({ protocol: /^https?$/ }).max(2_000),
    keys: z.strictObject({ p256dh: key, auth: key }),
  }),
]);
export type PushDevice = z.infer<typeof pushDeviceSchema>;

/** What a device gets. Encrypted on the way, so that the push service cannot read it. */
export interface PushMessage {
  /** The entry in the inbox. A newer message about it replaces the older one. */
  id: string;
  title: string;
  text: string;
}
