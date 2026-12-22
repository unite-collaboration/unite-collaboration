import { isIPv6 } from "node:net";
import { HttpException, Injectable } from "@nestjs/common";

const MINUTE = 60_000;
const MAX_KEYS = 100_000;

/** What can be tried how often. */
const limits = {
  /** One person from one place. Others elsewhere can still sign in with the same address. */
  signInHere: { times: 10, per: 15 * MINUTE },
  /** One person from anywhere, against guessing from many places. */
  signInAs: { times: 100, per: 60 * MINUTE },
  /** Anyone from one place. */
  signInFrom: { times: 100, per: 15 * MINUTE },
  /** The password or a passkey, asked for again before a change. */
  confirmPassword: { times: 10, per: 15 * MINUTE },
  /** Starting to use or make a passkey, which costs little and happens again after changing one's mind. */
  passkeyFrom: { times: 300, per: 15 * MINUTE },
  resetFrom: { times: 20, per: 60 * MINUTE },
  resetFor: { times: 5, per: 60 * MINUTE },
  linkFrom: { times: 60, per: 15 * MINUTE },
  /** Emails somebody can make this server send. */
  sendMail: { times: 30, per: 60 * MINUTE },
} as const;

export type Limit = keyof typeof limits;

export class TooManyAttempts extends HttpException {
  constructor(readonly seconds: number) {
    super(`Too many attempts. Try again in ${Math.ceil(seconds / 60)} minutes`, 429);
  }
}

/** Counts attempts. In memory, as there is only one server. After a restart, counting starts again. */
@Injectable()
export class Limiter {
  private readonly counts = new Map<string, { count: number; until: number }>();

  /**
   * Counts one attempt before it is made, so that many at once do not slip through. Refuses if there
   * were too many.
   */
  take(limit: Limit, who: string) {
    const { times, per } = limits[limit];
    const now = Date.now();
    const key = `${limit} ${who}`;
    let entry = this.counts.get(key);
    if (!entry || entry.until <= now) {
      if (this.counts.size >= MAX_KEYS) this.forgetOld(now);
      entry = { count: 0, until: now + per };
      this.counts.set(key, entry);
    }
    if (entry.count >= times) throw new TooManyAttempts((entry.until - now) / 1_000);
    entry.count++;
  }

  /** It was no wrong attempt after all. */
  giveBack(limit: Limit, who: string) {
    const entry = this.counts.get(`${limit} ${who}`);
    if (entry) entry.count = Math.max(0, entry.count - 1);
  }

  reset() {
    this.counts.clear();
  }

  private forgetOld(now: number) {
    for (const [key, { until }] of this.counts) if (until <= now) this.counts.delete(key);
    // Under attack. Forgetting the oldest is better than running out of memory.
    for (const key of this.counts.keys()) {
      if (this.counts.size < MAX_KEYS) break;
      this.counts.delete(key);
    }
  }
}

/** Whoever has an address in IPv6 has a whole network of them. */
export const placeOf = (ip: string) =>
  isIPv6(ip) && !ip.includes(".") ? networkOf(ip) : ip.replace(/^::ffff:/i, "");

function networkOf(ip: string) {
  const [start = "", end = ""] = ip.split("::");
  const [first, last] = [start, end].map((part) => part.split(":").filter(Boolean));
  const zeros = Array<string>(Math.max(0, 8 - (first?.length ?? 0) - (last?.length ?? 0))).fill(
    "0",
  );
  const groups = ip.includes("::") ? [...(first ?? []), ...zeros, ...(last ?? [])] : (first ?? []);
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
}
