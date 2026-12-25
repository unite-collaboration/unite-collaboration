import { createPrivateKey, type KeyObject, sign } from "node:crypto";
import { connect } from "node:http2";
import type { PushDevice, PushMessage } from "@unite/contracts";
import type { Channel, Delivery, Device } from "./channel.js";

const TIMEOUT_MS = 15_000;
/** Afterwards, the email has been there long since. */
const KEEP_SECONDS = 24 * 60 * 60;
/** Apple refuses proofs older than an hour, and new ones more often than every twenty minutes. */
const RENEW_MS = 40 * 60_000;

/** Tests put something else in their place. */
export const appleServers = {
  production: "https://api.push.apple.com",
  development: "https://api.sandbox.push.apple.com",
};

type AppleDevice = Extract<PushDevice, { kind: "apple" }>;

/** How it is kept in the database. One device can have several accounts, so the token alone is not enough. */
export const appleAddress = ({ environment, token, account }: AppleDevice) =>
  `${environment}:${token}:${account}`;

interface AppleKey {
  key: KeyObject;
  keyId: string;
  teamId: string;
  appId: string;
}

/**
 * Whoever publishes the app has a key for it at Apple. Without one, the app shows what is new only while it runs. Throws if it
 * is set up halfway.
 */
export function appleKey(): AppleKey | undefined {
  const {
    APPLE_PUSH_KEY: pem,
    APPLE_PUSH_KEY_ID: keyId,
    APPLE_TEAM_ID: teamId,
    APPLE_APP_ID: appId,
  } = process.env;
  if (!pem && !keyId && !teamId) return undefined;
  if (!pem || !keyId || !teamId) {
    throw new Error("APPLE_PUSH_KEY, APPLE_PUSH_KEY_ID and APPLE_TEAM_ID belong together");
  }
  try {
    // In an .env file it is one line.
    const key = createPrivateKey(pem.replaceAll("\\n", "\n"));
    if (key.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw new Error("Another kind");
    return { key, keyId, teamId, appId: appId || "com.unite-collaboration.app" };
  } catch {
    throw new Error("APPLE_PUSH_KEY has to be the content of the .p8 file from Apple");
  }
}

const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");

/** The app for iOS and macOS, through Apple. */
export class AppleChannel implements Channel {
  private readonly key = appleKey();
  private proof: { token: string; at: number } | undefined;

  get enabled() {
    return this.key !== undefined;
  }

  accepts() {
    return this.enabled;
  }

  async send({ address }: Device, message: PushMessage): Promise<Delivery> {
    const [environment, token, account] = address.split(":");
    // Whoever takes the key away may bring it back.
    if (!this.key) return "failed";
    if (environment !== "production" && environment !== "development") return "gone";
    const headers = {
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${this.prove(this.key)}`,
      "apns-topic": this.key.appId,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1_000) + KEEP_SECONDS),
      // Newer news about the same thing replaces what was there.
      "apns-collapse-id": message.id,
    };
    // Apple can read this, unlike what browsers get. So it says who did what, but not what it is about.
    const body = {
      aps: {
        alert: { title: message.title },
        badge: message.badge,
        // What somebody can do with it at once, see `Notifications.swift`.
        category: "news",
        sound: "default",
        "thread-id": account,
      },
      id: message.id,
      account,
    };
    try {
      const { status, reason } = await post(appleServers[environment], headers, body);
      if (status === 200) return "sent";
      if (status === 410 || reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic") {
        return "gone";
      }
      console.error(`Apple did not take a message: ${reason || status}`);
      return "failed";
    } catch {
      return "failed";
    }
  }

  private prove({ key, keyId, teamId }: AppleKey) {
    const now = Date.now();
    if (!this.proof || now - this.proof.at > RENEW_MS) {
      const claims = { iss: teamId, iat: Math.floor(now / 1_000) };
      const content = `${encode({ alg: "ES256", kid: keyId })}.${encode(claims)}`;
      const signature = sign("sha256", Buffer.from(content), { key, dsaEncoding: "ieee-p1363" });
      this.proof = { token: `${content}.${signature.toString("base64url")}`, at: now };
    }
    return this.proof.token;
  }
}

/** Apple speaks only HTTP/2, which `fetch` does not. */
function post(origin: string, headers: Record<string, string>, body: object) {
  return new Promise<{ status: number; reason: string }>((resolve, reject) => {
    const connection = connect(origin);
    const fail = (error: Error) => {
      connection.destroy();
      reject(error);
    };
    connection.on("error", fail);
    connection.setTimeout(TIMEOUT_MS, () => fail(new Error("Took too long")));
    const request = connection.request(headers);
    const chunks: Buffer[] = [];
    let status = 0;
    request.on("error", fail);
    request.on("response", (answer) => {
      status = Number(answer[":status"]);
    });
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      connection.close();
      let reason = "";
      try {
        reason = JSON.parse(Buffer.concat(chunks).toString()).reason ?? "";
      } catch {}
      resolve({ status, reason });
    });
    request.end(JSON.stringify(body));
  });
}
