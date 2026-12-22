import { randomBytes, type ScryptOptions, scrypt, timingSafeEqual } from "node:crypto";
import { ServiceUnavailableException } from "@nestjs/common";

/** What OWASP recommends for scrypt. Each hash takes 128 MB and a good part of a second. */
const [LOG_N, R, P] = [17, 8, 1];
const LENGTH = 32;
/** Without a limit, a few sign-ins at once would use up all the memory. */
const MAX_RUNNING = 2;
const MAX_WAITING = 50;

let running = 0;
const waiting: (() => void)[] = [];

async function derive(password: string, salt: Buffer, logN: number, r: number, p: number) {
  if (running >= MAX_RUNNING) {
    if (waiting.length >= MAX_WAITING) throw new ServiceUnavailableException("Try again shortly");
    // Whoever is done hands over their place.
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else running++;
  try {
    const options: ScryptOptions = { N: 2 ** logN, r, p, maxmem: 2 * 128 * 2 ** logN * r };
    return await new Promise<Buffer>((resolve, reject) =>
      // The same letters can be typed in different ways.
      scrypt(password.normalize("NFKC"), salt, LENGTH, options, (error, key) =>
        error ? reject(error) : resolve(key),
      ),
    );
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

/** Contains its own settings, so that they can be raised without making old ones useless. */
const format = (salt: Buffer, key: Buffer) =>
  ["scrypt", LOG_N, R, P, salt.toString("base64"), key.toString("base64")].join("$");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return format(salt, await derive(password, salt, LOG_N, R, P));
}

/** Belongs to nobody, and takes as long to check as any other. */
const NOBODY = format(Buffer.alloc(16), Buffer.alloc(LENGTH));

/** Without a hash, it takes just as long, so that nobody can measure which accounts exist. */
export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
  const [, logN, r, p, salt = "", key = ""] = (hash ?? NOBODY).split("$");
  const derived = await derive(
    password,
    Buffer.from(salt, "base64"),
    Number(logN),
    Number(r),
    Number(p),
  );
  return timingSafeEqual(derived, Buffer.from(key, "base64")) && hash !== undefined;
}
