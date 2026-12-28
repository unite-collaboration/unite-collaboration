import type { PushMessage } from "@unite/contracts";
import { generateRequestDetails } from "web-push";
import { readOrigins } from "../origins.js";
import { publicUrl } from "../public-url.js";
import type { Channel, Delivery, Device } from "./channel.js";

const TIMEOUT_MS = 15_000;
/** Afterwards, the email has been there long since. */
const KEEP_SECONDS = 24 * 60 * 60;

/** The services of Chrome, Edge, Firefox and Safari. */
const SERVICES = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
];

/** Further origins, separated by commas, for a browser with a push service of its own. */
const furtherOrigins = () => readOrigins(process.env.PUSH_ORIGINS ?? "").origins;

/** Browsers, also when unite is on the home screen of an iPhone. */
export class WebChannel implements Channel {
  constructor(
    private readonly identity: () => Promise<{ publicKey: string; privateKey: string }>,
  ) {}

  /** Browsers name the address. Without a list, members could make the server call its own network. */
  accepts(address: string) {
    if (!URL.canParse(address)) return false;
    const { origin, protocol, hostname, port, username, password } = new URL(address);
    if (furtherOrigins().includes(origin)) return true;
    const isKnown = SERVICES.some((name) => hostname === name || hostname.endsWith(`.${name}`));
    return isKnown && protocol === "https:" && !port && !username && !password;
  }

  async send({ address, keys }: Device, message: PushMessage): Promise<Delivery> {
    if (!keys || !this.accepts(address)) return "gone";
    const identity = await this.identity();
    let request: ReturnType<typeof generateRequestDetails>;
    try {
      const { protocol, origin } = publicUrl();
      request = generateRequestDetails({ endpoint: address, keys }, JSON.stringify(message), {
        vapidDetails: {
          subject: protocol === "https:" ? origin : "mailto:nobody@localhost.localdomain",
          ...identity,
        },
        TTL: KEEP_SECONDS,
        // Newer news about the same thing replaces what a device has not fetched yet.
        topic: message.id.replaceAll("-", ""),
        urgency: "high",
      });
    } catch {
      // The keys are no keys.
      return "gone";
    }
    try {
      const response = await fetch(address, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // `fetch` sets the length itself.
        headers: Object.entries(request.headers)
          .filter(([name]) => name.toLowerCase() !== "content-length")
          .map(([name, value]): [string, string] => [name, String(value)]),
        body: new Uint8Array(request.body as Buffer),
      });
      await response.body?.cancel();
      if (response.ok) return "sent";
      return response.status === 404 || response.status === 410 ? "gone" : "failed";
    } catch {
      return "failed";
    }
  }
}
