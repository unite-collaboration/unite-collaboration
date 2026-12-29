import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { eq, isNotNull } from "drizzle-orm";
import { lockAccounts } from "./accounts/accounts.service.js";
import type { Database, Transaction } from "./database/database.js";
import {
  account,
  agentConnection,
  pushDevice,
  pushIdentity,
  sharedVoice,
} from "./database/schema.js";

/** So that a value from before there was a key can be told from an encrypted one. */
const PREFIX = "enc1:";
const MIN_KEY_LENGTH = 32;
const [IV_BYTES, TAG_BYTES] = [12, 16];

/**
 * From the settings, and never in the database: a copy of the database alone then opens nothing elsewhere. The first
 * one encrypts, further ones after a comma still open what was encrypted before.
 */
export function encryptionKeys(setting = process.env.ENCRYPTION_KEY): Buffer[] {
  const keys = (setting ?? "")
    .split(",")
    .map((key) => key.trim())
    .filter(Boolean);
  if (keys.some((key) => key.length < MIN_KEY_LENGTH)) {
    throw new Error(
      `ENCRYPTION_KEY needs at least ${MIN_KEY_LENGTH} characters, for example from: openssl rand -hex 32`,
    );
  }
  return keys.map((key) => createHash("sha256").update(key).digest());
}

/** What a secret is for is part of it: moved to somebody else in the database, it opens nothing. */
export const secretOf = {
  google: (actorId: string) => `google:${actorId}`,
  webhook: (agentId: string) => `webhook:${agentId}`,
  push: () => "push",
  voice: (id: string) => `voice:${id}`,
};

/** Without a key in the settings, everything stays as it is. */
export function encrypt(secret: string, about: string): string {
  const [key] = encryptionKeys();
  if (!key) return secret;
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(about));
  const content = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), content]).toString("base64url");
}

class UnreadableSecretError extends Error {
  constructor() {
    super(
      "ENCRYPTION_KEY is missing or not the one that the secrets in the database were encrypted with. Set it to that one again. If it is lost, run: forget-secrets",
    );
  }
}

export const decrypt = (stored: string, about: string) =>
  open(stored, about, encryptionKeys()).secret;

function open(stored: string, about: string, keys: Buffer[]) {
  if (!stored.startsWith(PREFIX)) return { secret: stored, isCurrent: keys.length === 0 };
  const bytes = Buffer.from(stored.slice(PREFIX.length), "base64url");
  for (const [index, key] of keys.entries()) {
    try {
      const iv = bytes.subarray(0, IV_BYTES);
      const options = { authTagLength: TAG_BYTES };
      const cipher = createDecipheriv("aes-256-gcm", key, iv, options)
        .setAAD(Buffer.from(about))
        .setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      const content = bytes.subarray(IV_BYTES + TAG_BYTES);
      const secret = Buffer.concat([cipher.update(content), cipher.final()]).toString("utf8");
      return { secret, isCurrent: index === 0 };
    } catch {
      // Perhaps it was one of the others.
    }
  }
  throw new UnreadableSecretError();
}

/** Every secret in the database that has to be sent somewhere, so that a hash is not enough, and the voices of people. */
async function everySecret(tx: Transaction) {
  const accounts = await tx.select().from(account).where(isNotNull(account.refreshToken));
  const webhooks = await tx
    .select()
    .from(agentConnection)
    .where(isNotNull(agentConnection.webhookToken));
  const identities = await tx.select().from(pushIdentity);
  const voices = await tx.select().from(sharedVoice);
  return [
    ...accounts.map(({ actorId, refreshToken }) => ({
      stored: refreshToken as string,
      about: secretOf.google(actorId),
      save: (value: string) =>
        tx.update(account).set({ refreshToken: value }).where(eq(account.actorId, actorId)),
      forget: () =>
        tx
          .update(account)
          .set({ refreshToken: null, permissions: [] })
          .where(eq(account.actorId, actorId)),
    })),
    ...webhooks.map(({ agentId, webhookToken }) => ({
      stored: webhookToken as string,
      about: secretOf.webhook(agentId),
      save: (value: string) =>
        tx
          .update(agentConnection)
          .set({ webhookToken: value })
          .where(eq(agentConnection.agentId, agentId)),
      forget: () =>
        tx
          .update(agentConnection)
          .set({ webhookUrl: null, webhookToken: null })
          .where(eq(agentConnection.agentId, agentId)),
    })),
    ...identities.map(({ privateKey }) => ({
      stored: privateKey,
      about: secretOf.push(),
      save: (value: string) => tx.update(pushIdentity).set({ privateKey: value }),
      forget: async () => {
        await tx.delete(pushIdentity);
        // Browsers only take messages from the server they know.
        await tx.delete(pushDevice).where(eq(pushDevice.kind, "web"));
      },
    })),
    ...voices.map(({ id, print }) => ({
      stored: print,
      about: secretOf.voice(id),
      save: (value: string) =>
        tx.update(sharedVoice).set({ print: value }).where(eq(sharedVoice.id, id)),
      forget: () => tx.delete(sharedVoice).where(eq(sharedVoice.id, id)),
    })),
  ];
}

/**
 * Before the server starts: encrypts with the current key what is not yet. Refuses to go on if something cannot be read,
 * rather than failing later, one person at a time.
 */
export async function encryptSecrets(db: Database) {
  const keys = encryptionKeys();
  await db.transaction(async (tx) => {
    await lockAccounts(tx);
    for (const { stored, about, save } of await everySecret(tx)) {
      const { secret, isCurrent } = open(stored, about, keys);
      if (!isCurrent) await save(encrypt(secret, about));
    }
  });
}

/** For whoever has lost the key. Says how many could not be read. People then allow it again. */
export async function forgetUnreadableSecrets(db: Database) {
  const keys = encryptionKeys();
  return db.transaction(async (tx) => {
    await lockAccounts(tx);
    let forgotten = 0;
    for (const { stored, about, forget } of await everySecret(tx)) {
      try {
        open(stored, about, keys);
      } catch {
        await forget();
        forgotten++;
      }
    }
    return forgotten;
  });
}
