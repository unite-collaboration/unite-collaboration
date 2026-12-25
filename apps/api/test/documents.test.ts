import {
  BODY_FRAGMENT,
  EMPTY_BODY,
  type EntityVersion,
  type TextPart,
  type VersionChanges,
} from "@unite/contracts";
import type { Body } from "@unite/sync";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { replaceBlocks, toBlocks } from "../src/documents/body-editor.js";
import { Device, type Member, startWorkspace } from "./workspace.js";

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let ben: Member;
const devices: Device[] = [];

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  ben = await workspace.addMember("human", "Ben");
});

afterEach(() => {
  vi.useRealTimers();
  for (const device of devices.splice(0)) device.crash();
});

afterAll(() => workspace.stop());

async function device(member: Member) {
  const started = await Device.start(workspace.url, member);
  devices.push(started);
  return started;
}

const eventually = (check: () => unknown, timeout = 10_000) =>
  vi.waitFor(check, { timeout, interval: 20 });

const fragment = (body: Body) => body.doc.getXmlFragment(BODY_FRAGMENT);

/** Adds a paragraph the way the editor stores it. */
function addParagraph(body: Body, text: string): Y.XmlText {
  const content = new Y.XmlText(text);
  body.doc.transact(() => {
    const group = fragment(body).get(0) as Y.XmlElement;
    const container = new Y.XmlElement("blockContainer");
    container.setAttribute("id", crypto.randomUUID());
    const paragraph = new Y.XmlElement("paragraph");
    paragraph.insert(0, [content]);
    container.insert(0, [paragraph]);
    group.insert(group.length, [container]);
  });
  return content;
}

const plain = (body: Body) =>
  fragment(body)
    .toString()
    .replace(/<\/paragraph>/g, "\n")
    .replace(/<[^>]*>/g, "")
    .trim();

async function get<T>(path: string): Promise<T> {
  const headers = { authorization: `Bearer ${anna.token}` };
  return (await fetch(`${workspace.url}/api/entities/${path}`, { headers })).json();
}
const history = (id: string) => get<EntityVersion[]>(`${id}/history`);
const changes = (id: string, version: number) => get<VersionChanges>(`${id}/history/${version}`);

async function sharedDocument() {
  const [a, b] = [await device(anna), await device(ben)];
  const id = await a.client.create("document", { title: "Minutes" });
  await eventually(() => expect(b.client.get(id)).toBeDefined());
  const [bodyA, bodyB] = [
    await a.client.openBody("document", id),
    await b.client.openBody("document", id),
  ];
  return { a, b, id, bodyA, bodyB };
}

const settled = (...all: Device[]) =>
  eventually(() => {
    for (const each of all) expect(each.client.pendingCount).toBe(0);
  });

describe("writing together", () => {
  it("merges what two people type in the same paragraph", async () => {
    const { bodyA, bodyB } = await sharedDocument();
    const text = addParagraph(bodyA, "We meet on Monday");
    await eventually(() => expect(plain(bodyB)).toBe("We meet on Monday"));
    const same = bodyB.doc.getXmlFragment(BODY_FRAGMENT).toString();
    expect(same).toContain("We meet");
    const textB = findText(bodyB);
    text.insert(0, "Reminder: ");
    textB.insert(textB.length, " at noon");
    for (const body of [bodyA, bodyB]) {
      await eventually(() => expect(plain(body)).toBe("Reminder: We meet on Monday at noon"));
    }
  });

  it("works offline, survives a crash, and is there without having been opened", async () => {
    const { a, b, id, bodyB } = await sharedDocument();
    // The other device can have it before the answer is back here.
    await settled(a);
    a.goOffline();
    const created = await a.client.create("document", { title: "Written on a train" });
    const offline = await a.client.openBody("document", created);
    addParagraph(offline, "First");
    await offline.flush();
    addParagraph(offline, "Second");
    await offline.flush();
    // Created plus one single change for all the text.
    expect(a.client.pendingCount).toBe(2);
    addParagraph(bodyB, "Meanwhile");
    await bodyB.flush();
    a.crash();
    await a.start();
    expect(plain(await a.client.openBody("document", created))).toBe("First\nSecond");

    a.goOnline();
    await settled(a, b);
    await eventually(() => expect(b.client.get(created)).toBeDefined());
    b.goOffline();
    await eventually(async () =>
      expect(plain(await b.client.openBody("document", created))).toBe("First\nSecond"),
    );
    await eventually(async () =>
      expect(plain(await a.client.openBody("document", id))).toBe("Meanwhile"),
    );
  });

  it("keeps text written offline in a document that was deleted meanwhile", async () => {
    const { a, b, id, bodyB } = await sharedDocument();
    b.goOffline();
    addParagraph(bodyB, "Too good to lose");
    await bodyB.flush();
    await a.client.delete("document", id);
    await settled(a);
    b.goOnline();
    await settled(b);
    await eventually(() => expect(a.client.get(id)).toBeDefined());
    expect((await history(id)).map(({ operation }) => operation)).toEqual([
      "restore",
      "delete",
      "create",
    ]);
  });

  it("rejects damaged text without holding up what follows", async () => {
    const { id } = await sharedDocument();
    const edit = (update: string) => ({
      id: crypto.randomUUID(),
      op: "edit",
      type: "document",
      entityId: id,
      update,
    });
    const response = await fetch(`${workspace.url}/api/sync/push`, {
      method: "POST",
      headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
      body: JSON.stringify({ mutations: [edit("AQID"), edit("/////w=="), edit("AAA=")] }),
    });
    const { results } = await response.json();
    expect(results.map((result: { status: string }) => result.status)).toEqual([
      "rejected",
      "rejected",
      "applied",
    ]);
  });
});

describe("an empty document", () => {
  it("has one root, also when several people start at once", async () => {
    const { a, b, id, bodyA, bodyB } = await sharedDocument();
    b.goOffline();
    addParagraph(bodyA, "Anna starts");
    addParagraph(bodyB, "Ben starts");
    await Promise.all([bodyA.flush(), bodyB.flush()]);
    b.goOnline();
    await settled(a, b);
    for (const body of [bodyA, bodyB]) {
      await eventually(() => expect(plain(body)).toContain("Anna starts"));
      await eventually(() => expect(plain(body)).toContain("Ben starts"));
      expect(fragment(body).length).toBe(1);
    }
    await a.client.restore("document", id, 1);
    for (const body of [bodyA, bodyB]) {
      await eventually(() => expect(plain(body)).toBe(""));
      expect(fragment(body).toString()).toContain("<paragraph");
    }
  });

  it("starts with what the editor itself would create", () => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Buffer.from(EMPTY_BODY, "base64"));
    const before = Y.encodeStateVector(doc);
    replaceBlocks(doc, toBlocks(doc));
    expect(Y.encodeStateVector(doc)).toEqual(before);
  });
});

describe("history", () => {
  it("shows hours of joint writing as a few entries that say who wrote what", async () => {
    const { a, b, id, bodyA, bodyB } = await sharedDocument();
    const text = addParagraph(bodyA, "Budget:");
    await eventually(() => expect(plain(bodyB)).toBe("Budget:"));
    for (let index = 0; index < 60; index++) {
      text.insert(text.length, " a");
      const textB = findText(bodyB);
      textB.insert(textB.length, " b");
      await Promise.all([bodyA.flush(), bodyB.flush()]);
      if (index === 30) await b.client.update("document", id, { title: "Budget" });
    }
    await settled(a, b);

    const entries = await history(id);
    expect(entries.map(({ operation }) => operation)).toEqual(["update", "create"]);
    expect(entries[0]?.changes).toHaveLength(2);
    expect(entries[0]?.changes).toEqual(
      expect.arrayContaining([
        { actorId: anna.actor.id, fields: ["body"] },
        { actorId: ben.actor.id, fields: ["body", "title"] },
      ]),
    );
    const { blocks, fields } = await changes(id, 2);
    expect(fields).toMatchObject([{ field: "title" }]);
    const count = (actorId: string, letter: string) =>
      blocks
        .flatMap(({ parts }) => parts)
        .filter((part: TextPart) => part.kind === "added" && part.actorId === actorId)
        .map((part) => part.text.split(letter).length - 1)
        .reduce((sum, value) => sum + value, 0);
    expect(count(ben.actor.id, "b")).toBe(60);
    expect(count(anna.actor.id, "b")).toBe(0);
  });

  it("starts a new entry after a break, shows the difference and brings the old text back", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { a, b, id, bodyA, bodyB } = await sharedDocument();
    const text = addParagraph(bodyA, "The offer is 100 euros");
    await bodyA.flush();
    await settled(a);
    vi.setSystemTime(Date.now() + 11 * 60_000);
    text.delete(13, 3);
    text.insert(13, "200");
    addParagraph(bodyA, "Valid until May");
    await bodyA.flush();
    await settled(a);

    expect(await history(id)).toHaveLength(3);
    const { blocks } = await changes(id, 3);
    expect(blocks).toMatchObject([
      {
        kind: "changed",
        parts: [
          { text: "The offer is ", kind: "same" },
          { text: "100", kind: "removed" },
          { text: "200", kind: "added", actorId: anna.actor.id },
          { text: " euros", kind: "same" },
        ],
      },
      { kind: "added", parts: [{ text: "Valid until May", kind: "added" }] },
    ]);

    await b.client.restore("document", id, 2);
    for (const body of [bodyA, bodyB]) {
      await eventually(() => expect(plain(body)).toBe("The offer is 100 euros"));
    }
    await b.client.restore("document", id, 3);
    for (const body of [bodyA, bodyB]) {
      await eventually(() => expect(plain(body)).toBe("The offer is 200 euros\nValid until May"));
    }
  });

  it("gives long work an entry per hour", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { a, id, bodyA } = await sharedDocument();
    for (let minute = 0; minute < 150; minute += 5) {
      addParagraph(bodyA, `Minute ${minute}`);
      await bodyA.flush();
      await settled(a);
      vi.setSystemTime(Date.now() + 5 * 60_000);
    }
    expect(await history(id)).toHaveLength(4);
  });

  it("stores long writing in few rows", async () => {
    const { a, id, bodyA } = await sharedDocument();
    const text = addParagraph(bodyA, "Start");
    for (let index = 0; index < 250; index++) {
      text.insert(text.length, "x");
      await bodyA.flush();
      if (index % 5 === 0) await settled(a);
    }
    await settled(a);
    const { rows } = await workspace.sql.query(
      `select (select count(*)::int from body_update where entity_id = $1) as updates,
              (select count(*)::int from entity_version where entity_id = $1) as versions`,
      [id],
    );
    expect(rows[0].updates).toBeLessThanOrEqual(100);
    expect(rows[0].versions).toBe(2);
    const fresh = await device(ben);
    await eventually(async () =>
      expect(plain(await fresh.client.openBody("document", id))).toBe(`Start${"x".repeat(250)}`),
    );
  });
});

describe("chaos", () => {
  function random(seed: number) {
    let state = seed;
    return (limit: number) => {
      state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
      return Math.floor(state / 65_536) % limit;
    };
  }
  const seeds = process.env.CHAOS_SEEDS?.split(",").map(Number) ?? [1, 2, 3];

  it.each(seeds)("loses no word and ends with the same text everywhere (seed %i)", async (seed) => {
    const all = [await device(anna), await device(ben), await device(anna)];
    const next = random(seed);
    const first = all[0] as Device;
    const id = await first.client.create("document", { title: "Chaos" });
    await eventually(() => {
      for (const each of all) expect(each.client.get(id)).toBeDefined();
    });
    const open = (each: Device) => each.client.openBody("document", id);
    const bodies = await Promise.all(all.map(open));
    const words: string[] = [];

    for (let step = 0; step < 300; step++) {
      const index = next(all.length);
      const actor = all[index] as Device;
      const body = bodies[index] as Body;
      const dice = next(100);
      if (dice < 8) actor.goOffline();
      else if (dice < 22) actor.goOnline();
      else if (dice < 28) !actor.isOffline && actor.loseNextResponse();
      else if (dice < 31) {
        await body.flush();
        actor.crash();
        await actor.start();
        bodies[index] = await open(actor);
      } else {
        const word = `[${step}]`;
        words.push(word);
        const text = dice < 60 && plain(body) ? findText(body) : undefined;
        if (text) text.insert(next(2) ? 0 : text.length, word);
        else addParagraph(body, word);
      }
      if (dice % 5 === 0) await new Promise((resolve) => setTimeout(resolve, 10));
    }

    await Promise.all(bodies.map((body) => body.flush()));
    for (const each of all) each.goOnline();
    await settled(...all);
    await eventually(() => {
      const [one, ...others] = bodies.map((body) => fragment(body).toString());
      for (const other of others) expect(other).toBe(one);
    });
    const fresh = await device(ben);
    await eventually(async () => {
      const text = plain(await open(fresh));
      expect(words.filter((word) => text.split(word).length !== 2)).toEqual([]);
    });
    expect(await history(id)).toHaveLength(2);
  });
});

/** The text of the first paragraph that has any. */
function findText(body: Body): Y.XmlText {
  const visit = (node: Y.XmlFragment): Y.XmlText | undefined => {
    for (const child of node.toArray()) {
      const found = child instanceof Y.XmlText ? child : visit(child as Y.XmlElement);
      if (found) return found;
    }
    return undefined;
  };
  const text = visit(fragment(body));
  if (!text) throw new Error("There is no text yet");
  return text;
}
