import type { PushMessage } from "@unite/contracts";
import type { pushDevice } from "../database/schema.js";

/** "gone" means that the device can never be reached there again, "failed" that it may work later. */
export type Delivery = "sent" | "gone" | "failed";

export type Device = Pick<typeof pushDevice.$inferSelect, "id" | "address" | "keys">;

/** One way to reach devices: `WebChannel` for browsers, `AppleChannel` for the app. A new one needs a kind in the contracts. */
export interface Channel {
  /** Whether this server will send to this address at all. */
  accepts(address: string): boolean;
  send(device: Device, message: PushMessage): Promise<Delivery>;
}
