import { createHash, generateKeyPairSync, type KeyObject, randomBytes, sign } from "node:crypto";
import type { NewPasskey, UsedPasskey } from "@unite/contracts";

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest();
const encode = (data: Buffer | string) => Buffer.from(data).toString("base64url");

/** The few kinds of CBOR that a passkey consists of. */
function cbor(value: number | string | Buffer | Map<number | string, unknown>): Buffer {
  const head = (kind: number, size: number) =>
    size < 24
      ? Buffer.from([(kind << 5) | size])
      : size < 256
        ? Buffer.from([(kind << 5) | 24, size])
        : Buffer.from([(kind << 5) | 25, size >> 8, size & 255]);
  if (typeof value === "number") return value < 0 ? head(1, -1 - value) : head(0, value);
  if (typeof value === "string")
    return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)]);
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  const entries = [...value].flatMap(([key, each]) => [cbor(key), cbor(each as string)]);
  return Buffer.concat([head(5, value.size), ...entries]);
}

/** How an answer differs from what an honest browser and an honest device would send. */
export interface Lies {
  origin?: string;
  domain?: string;
  type?: string;
  challenge?: string;
  /** Without asking for a face, finger or PIN. */
  unverified?: boolean;
  counter?: number;
  userHandle?: string;
  signedBy?: KeyObject;
}

interface Kept {
  id: string;
  key: KeyObject;
  user: string;
  counter: number;
}

/** A phone or a password manager: makes passkeys, keeps their secret half, and signs with it. */
export class Authenticator {
  readonly kept: Kept[] = [];

  /** Synced ones are on several devices, so they cannot count how often they were used. */
  constructor(private readonly synced = true) {}

  // biome-ignore lint/suspicious/noExplicitAny: what the server answered
  create(options: any, lies: Lies = {}): NewPasskey {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const { x = "", y = "" } = publicKey.export({ format: "jwk" });
    const id = randomBytes(16);
    this.kept.push({ id: encode(id), key: privateKey, user: options.user.id, counter: 0 });
    const coordinates = [x, y].map((each) => Buffer.from(each, "base64url")) as [Buffer, Buffer];
    const key = cbor(
      new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, coordinates[0]],
        [-3, coordinates[1]],
      ]),
    );
    const about = Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, key]);
    const authData = this.data(lies.domain ?? options.rp.id, 0, 0x40, lies, about);
    const attestation = new Map<string, unknown>([
      ["fmt", "none"],
      ["attStmt", new Map()],
      ["authData", authData],
    ]);
    return {
      id: encode(id),
      rawId: encode(id),
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: this.client("webauthn.create", options.challenge, lies),
        attestationObject: encode(cbor(attestation)),
        transports: ["internal"],
      },
    };
  }

  // biome-ignore lint/suspicious/noExplicitAny: what the server answered
  get(options: any, lies: Lies = {}, which = this.kept.at(-1)): UsedPasskey {
    if (!which) throw new Error("No passkey here");
    if (!this.synced) which.counter++;
    const authData = this.data(lies.domain ?? options.rpId, lies.counter ?? which.counter, 0, lies);
    const clientDataJSON = this.client("webauthn.get", options.challenge, lies);
    const signed = Buffer.concat([authData, sha256(Buffer.from(clientDataJSON, "base64url"))]);
    return {
      id: which.id,
      rawId: which.id,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON,
        authenticatorData: encode(authData),
        signature: encode(sign("sha256", signed, lies.signedBy ?? which.key)),
        userHandle: lies.userHandle ?? which.user,
      },
    };
  }

  private client(type: string, challenge: string, lies: Lies) {
    return encode(
      JSON.stringify({
        type: lies.type ?? type,
        challenge: lies.challenge ?? challenge,
        origin: lies.origin ?? new URL(process.env.PUBLIC_URL || "http://localhost:3000").origin,
        crossOrigin: false,
      }),
    );
  }

  private data(domain: string, counter: number, flags: number, lies: Lies, rest = Buffer.alloc(0)) {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(counter);
    const all = 0x01 | (lies.unverified ? 0 : 0x04) | (this.synced ? 0x18 : 0) | flags;
    return Buffer.concat([sha256(domain), Buffer.from([all]), count, rest]);
  }
}
