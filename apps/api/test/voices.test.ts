import { randomUUID } from "node:crypto";
import type { ReadVoice, SharedVoices } from "@unite/contracts";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { AccountsService } from "../src/accounts/accounts.service.js";
import type { Database } from "../src/database/database.js";
import { DATABASE } from "../src/database/database.module.js";
import { encryptSecrets, forgetUnreadableSecrets } from "../src/encryption.js";
import { type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
let agent: Member;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
  agent = await workspace.addMember("agent", "Claude");
});
afterAll(() => workspace.stop());
beforeEach(() => workspace.sql.query("truncate shared_voice, voice_refusal"));
afterEach(() => vi.unstubAllEnvs());

async function call(token: string, method: string, path = "", body?: object) {
  const response = await fetch(`${workspace.url}/api/voices${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body && { "content-type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  const answer = await response.text();
  return { status: response.status, body: answer ? JSON.parse(answer) : undefined };
}
const look = async (token = anna.token) => (await call(token, "GET")).body as SharedVoices;
const member = ({ actor }: Member) => ({ kind: "member", id: actor.id });
const print = { source: "meeting/Person 1", values: "AACAPwAAgD8=", seconds: 12.5 };
const voice = (person: object) => ({ id: randomUUID(), person, print });
const add = (...voices: object[]) => call(anna.token, "POST", "", { voices });
const read = async (token: string, ...ids: string[]) =>
  (await call(token, "POST", "/read", { ids })).body as ReadVoice[];

async function newContact() {
  const id = randomUUID();
  const push = async (...changes: object[]) => {
    const response = await fetch(`${workspace.url}/api/sync/push`, {
      method: "POST",
      headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
      body: JSON.stringify({
        mutations: changes.map((change) => ({
          id: randomUUID(),
          type: "contact",
          entityId: id,
          ...change,
        })),
      }),
    });
    const { results } = (await response.json()) as { results: { status: string }[] };
    expect(results.every(({ status }) => status === "applied")).toBe(true);
  };
  await push({ op: "create", data: { name: "Mira" } });
  return {
    person: { kind: "contact", id },
    erase: () => push({ op: "delete" }, { op: "erase" }),
  };
}

it("gives a voice to all people, and to no agent", async () => {
  const one = voice(member(anna));
  expect(await add(one)).toEqual({ status: 200, body: { rejected: [] } });
  // The answer got lost, so it comes again, with its id as an iPhone writes it.
  const again = await add({ ...one, id: one.id.toUpperCase() });
  expect(again).toEqual({ status: 200, body: { rejected: [] } });
  expect((await look(ben.token)).voices).toMatchObject([
    { id: one.id, person: one.person, namedById: anna.actor.id },
  ]);
  expect(await read(ben.token, one.id, randomUUID())).toEqual([{ id: one.id, print }]);
  const tries: [string, string, object?][] = [
    ["GET", ""],
    ["POST", "/read", { ids: [one.id] }],
    ["POST", "", { voices: [voice(member(ben))] }],
    ["POST", "/forget", { ids: [one.id] }],
    ["PUT", "/refusals", { person: member(anna), isRefused: true }],
  ];
  for (const [method, path, body] of tries) {
    expect((await call(agent.token, method, path, body)).status, path).toBe(403);
    expect((await call("nobody", method, path, body)).status, path).toBe(401);
  }
  expect((await add({ ...voice(member(anna)), print: { ...print, values: "?" } })).status).toBe(
    400,
  );
});

it("deletes a voice for everybody, and with whoever it belongs to", async () => {
  const mira = await newContact();
  const [first, second] = [voice(mira.person), voice(member(anna))];
  await add(first, second);
  await call(ben.token, "POST", "/forget", { ids: [second.id] });
  expect((await look()).voices.map(({ id }) => id)).toEqual([first.id]);
  await mira.erase();
  expect((await look()).voices).toEqual([]);
  // A device that was offline still has it.
  const late = voice(mira.person);
  expect((await add(late, voice(member(anna)))).body).toEqual({ rejected: [late.id] });
  await workspace.sql.query("truncate shared_voice");
  expect((await look()).voices).toEqual([]);

  const carla = await workspace.addMember("human", "Carla");
  await add(voice(member(carla)));
  await workspace.app.get(AccountsService).remove(carla.actor.id);
  expect((await look()).voices).toEqual([]);
  // Nor does it come back from a device that was offline.
  expect((await add(voice(member(carla)))).body.rejected).toHaveLength(1);
  expect((await look()).voices).toEqual([]);
});

it("takes no voice of whoever does not want it", async () => {
  await add(voice(member(ben)), voice(member(anna)));
  const refuse = (isRefused: boolean) =>
    call(ben.token, "PUT", "/refusals", { person: member(ben), isRefused });
  expect((await refuse(true)).status).toBe(204);
  expect((await refuse(true)).status).toBe(204);
  await add(voice(member(ben)));
  expect(await look()).toMatchObject({
    voices: [{ person: member(anna) }],
    refused: [member(ben)],
  });
  await refuse(false);
  await add(voice(member(ben)));
  expect((await look()).voices).toHaveLength(2);
  const nobody = { person: { kind: "contact", id: randomUUID() }, isRefused: true };
  expect((await call(anna.token, "PUT", "/refusals", nobody)).status).toBe(404);
});

it("keeps them encrypted, and changes the key", async () => {
  const db = workspace.app.get<Database>(DATABASE);
  const stored = async () =>
    (await workspace.sql.query("select print from shared_voice")).rows[0]?.print as string;
  const one = voice(member(anna));
  await add(one);
  expect(await stored()).toContain(print.values);
  vi.stubEnv("ENCRYPTION_KEY", "first-".repeat(8));
  await encryptSecrets(db);
  const before = await stored();
  expect(before).not.toContain(print.values);
  vi.stubEnv("ENCRYPTION_KEY", `${"second".repeat(8)},${"first-".repeat(8)}`);
  await encryptSecrets(db);
  expect(await stored()).not.toBe(before);
  expect(await read(ben.token, one.id)).toEqual([{ id: one.id, print }]);
  vi.stubEnv("ENCRYPTION_KEY", "another".repeat(8));
  expect(await forgetUnreadableSecrets(db)).toBe(1);
  expect((await look()).voices).toEqual([]);
});
