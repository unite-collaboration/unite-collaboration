import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Database } from "../src/database/database.js";
import { DATABASE } from "../src/database/database.module.js";
import {
  decrypt,
  encrypt,
  encryptionKeys,
  encryptSecrets,
  forgetUnreadableSecrets,
  secretOf,
} from "../src/encryption.js";
import { type Member, startWorkspace } from "./workspace.js";

const [FIRST, SECOND] = ["first-".repeat(8), "second".repeat(8)];

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let db: Database;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  db = workspace.app.get<Database>(DATABASE);
});
afterAll(() => workspace.stop());
afterEach(() => vi.unstubAllEnvs());

const useKey = (key: string) => vi.stubEnv("ENCRYPTION_KEY", key);

it("opens only with its key, and only for what it is for", () => {
  useKey(FIRST);
  const stored = encrypt("secret", secretOf.google("anna"));
  expect(stored).not.toContain("secret");
  expect(encrypt("secret", secretOf.google("anna"))).not.toBe(stored);
  expect(decrypt(stored, secretOf.google("anna"))).toBe("secret");
  expect(() => decrypt(stored, secretOf.google("ben"))).toThrow("ENCRYPTION_KEY");
  expect(() => decrypt(`${stored.slice(0, -2)}AA`, secretOf.google("anna"))).toThrow();
  useKey(SECOND);
  expect(() => decrypt(stored, secretOf.google("anna"))).toThrow("ENCRYPTION_KEY");
  useKey(`${SECOND}, ${FIRST}`);
  expect(decrypt(stored, secretOf.google("anna"))).toBe("secret");
  useKey("");
  expect(encrypt("secret", "push")).toBe("secret");
  expect(() => encryptionKeys("too short")).toThrow("openssl");
});

it("encrypts what is there, changes the key, and says what to do without it", async () => {
  const manage = (method: string, path: string, body?: object) =>
    fetch(`${workspace.url}/api/${path}`, {
      method,
      headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
  const webhookUrl = "https://api.anthropic.com/v1/routines/1/fire";
  const connected = await manage("PUT", "agent", { webhookUrl, webhookToken: "token-of-webhook" });
  expect(connected.status).toBe(200);
  await workspace.sql.query(
    "insert into account (actor_id, email, google_id, refresh_token) values ($1, $2, $3, $4)",
    [anna.actor.id, "anna@example.org", randomUUID(), "token-of-google"],
  );
  await workspace.sql.query(
    "insert into push_identity values ('public', 'private-of-push') on conflict do nothing",
  );
  const stored = async () =>
    JSON.stringify([
      (await workspace.sql.query("select refresh_token from account")).rows,
      (await workspace.sql.query("select webhook_token from agent_connection")).rows,
      (await workspace.sql.query("select private_key from push_identity")).rows,
    ]);

  await encryptSecrets(db);
  expect(await stored()).toContain("token-of-google");
  useKey(FIRST);
  await encryptSecrets(db);
  const encrypted = await stored();
  for (const plain of ["token-of", "private-of-push"]) expect(encrypted).not.toContain(plain);
  await encryptSecrets(db);
  expect(await stored()).toBe(encrypted);
  // What nobody typed again is still the same.
  expect((await manage("PUT", "agent", { webhookUrl })).status).toBe(200);
  const { rows } = await workspace.sql.query(
    "select agent_id, webhook_token from agent_connection",
  );
  expect(decrypt(rows[0].webhook_token, secretOf.webhook(rows[0].agent_id))).toBe(
    "token-of-webhook",
  );

  useKey(`${SECOND},${FIRST}`);
  await encryptSecrets(db);
  useKey(SECOND);
  await encryptSecrets(db);
  expect(await forgetUnreadableSecrets(db)).toBe(0);

  for (const wrong of ["", FIRST]) {
    useKey(wrong);
    await expect(encryptSecrets(db)).rejects.toThrow("forget-secrets");
  }
  expect(await forgetUnreadableSecrets(db)).toBe(3);
  await encryptSecrets(db);
  expect(await stored()).not.toContain("enc1:");
});
