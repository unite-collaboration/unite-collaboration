import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { PushDevice, PushMessage } from "@unite/contracts";
import { and, eq, notInArray, or, sql } from "drizzle-orm";
import { generateVAPIDKeys } from "web-push";
import { isOpen } from "../accounts/access.service.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { pushDevice, pushIdentity, session } from "../database/schema.js";
import { decrypt, encrypt, secretOf } from "../encryption.js";
import { AppleChannel, appleAddress } from "./apple-channel.js";
import type { Channel } from "./channel.js";
import { WebChannel } from "./web-channel.js";

type Kind = PushDevice["kind"];

/** Reaches the devices of a person, whatever they are. */
@Injectable()
export class PushService {
  private readonly apple = new AppleChannel();
  private readonly channels: Record<Kind, Channel> = {
    web: new WebChannel(() => this.identity()),
    apple: this.apple,
  };
  private known: Promise<{ publicKey: string; privateKey: string }> | undefined;

  constructor(@InjectDatabase() private readonly db: Database) {}

  /** What browsers need to subscribe. */
  async publicKey() {
    return (await this.identity()).publicKey;
  }

  /** Whether the app can be reached when it is closed. */
  get reachesApps() {
    return this.apple.enabled;
  }

  async isOn(sessionId: string) {
    return (await this.db.$count(pushDevice, eq(pushDevice.sessionId, sessionId))) > 0;
  }

  /** From now on, this device gets messages, and only for whoever is signed in there now. */
  async add(sessionId: string, device: PushDevice) {
    const { kind } = device;
    const address = kind === "web" ? device.endpoint : appleAddress(device);
    const keys = kind === "web" ? device.keys : null;
    if (!this.channels[kind].accepts(address)) {
      throw new BadRequestException("This push service is not known to the server");
    }
    await this.db.transaction(async (tx) => {
      await tx
        .delete(pushDevice)
        .where(or(eq(pushDevice.sessionId, sessionId), eq(pushDevice.address, address)));
      await tx.insert(pushDevice).values({ id: randomUUID(), sessionId, kind, address, keys });
    });
  }

  async remove(sessionId: string) {
    await this.db.delete(pushDevice).where(eq(pushDevice.sessionId, sessionId));
  }

  /** Sends to every device that does not have it yet. Says which have it, and whether some may later. */
  async send(actorId: string, message: PushMessage, reached: string[]) {
    const devices = await this.db
      .select({
        id: pushDevice.id,
        kind: pushDevice.kind,
        address: pushDevice.address,
        keys: pushDevice.keys,
      })
      .from(pushDevice)
      .innerJoin(session, eq(session.id, pushDevice.sessionId))
      .where(
        and(
          eq(session.actorId, actorId),
          isOpen,
          reached.length ? notInArray(pushDevice.id, reached) : undefined,
        ),
      );
    const results = await Promise.all(
      devices.map(async (device) => {
        const delivery = await this.channels[device.kind].send(device, message);
        if (delivery === "gone") {
          await this.db.delete(pushDevice).where(eq(pushDevice.id, device.id));
        }
        return { id: device.id, delivery };
      }),
    );
    return {
      reached: results.flatMap(({ id, delivery }) => (delivery === "sent" ? id : [])),
      complete: results.every(({ delivery }) => delivery !== "failed"),
    };
  }

  /** In the database, so that a backup brings it along: with another one, every device is lost. */
  private identity() {
    this.known ??= this.loadIdentity().catch((error) => {
      this.known = undefined;
      throw error;
    });
    return this.known;
  }

  private async loadIdentity() {
    const { publicKey, privateKey } = generateVAPIDKeys();
    await this.db
      .insert(pushIdentity)
      .values({ publicKey, privateKey: encrypt(privateKey, secretOf.push()) })
      .onConflictDoNothing();
    const [found] = await this.db.select().from(pushIdentity).orderBy(sql`1`).limit(1);
    if (!found) throw new Error("The identity for push services is missing");
    return { ...found, privateKey: decrypt(found.privateKey, secretOf.push()) };
  }
}
