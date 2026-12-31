import "reflect-metadata";
import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { type Actor, BODY_FRAGMENT, type TypeWithBody } from "@unite/contracts";
import { SyncClient } from "@unite/sync";
import { IDBFactory } from "fake-indexeddb";
import pg from "pg";
import { expect, vi } from "vitest";
import { WebSocket as NodeWebSocket } from "ws";
import { type XmlElement, XmlText } from "yjs";
import { AccessService } from "../src/accounts/access.service.js";
import { ActorsService } from "../src/actors/actors.service.js";
import { createApp } from "../src/app.js";
import type { Database } from "../src/database/database.js";
import { DATABASE } from "../src/database/database.module.js";

const SERVER = process.env.DATABASE_URL ?? "postgresql://unite:unite@127.0.0.1:5432/unite";

// The same as in docker-compose.yml.
process.env.S3_ENDPOINT ??= "http://127.0.0.1:3900";
process.env.S3_REGION ??= "local";
process.env.S3_BUCKET ??= "unite";
process.env.S3_ACCESS_KEY_ID ??= "unite-development";
process.env.S3_SECRET_ACCESS_KEY ??= "unite-development-secret";
// Hundreds of megabytes. `search.test.ts` puts something in its place.
process.env.SEARCH_MODEL ??= "off";

// Nobody expects records they have not made. `assets.test.ts` wants them.
process.env.LIBRARY ??= "off";

// Nobody asks the real Google: see `google.ts`.
process.env.GOOGLE_CLIENT_ID ??= "client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET ??= "google-secret";
process.env.MEMBERS ??= "example.org, Second.example, guest@gmail.com, guest@partner.example";

export interface Member {
  actor: Actor;
  token: string;
}

/** A running server on a database of its own. */
export async function startWorkspace() {
  const admin = new pg.Client({ connectionString: SERVER });
  await admin.connect();
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  await admin.query(`create database ${name}`);
  const databaseUrl = new URL(SERVER);
  databaseUrl.pathname = name;
  process.env.DATABASE_URL = databaseUrl.href;

  const app: NestFastifyApplication = await createApp();
  await app.listen(0, "127.0.0.1");
  const url = (await app.getUrl()).replace("[::1]", "127.0.0.1");
  const sql = new pg.Pool({ connectionString: databaseUrl.href });
  sql.on("error", () => {});

  return {
    app,
    url,
    sql,
    /** Connected to another database, so it stays when that of the workspace is away. */
    admin,
    /** Signed in already. How that happens is in `accounts.test.ts`. */
    async addMember(kind: Actor["kind"], memberName: string): Promise<Member> {
      const actors = app.get(ActorsService);
      if (kind === "agent") return actors.createAgent(memberName);
      const db = app.get<Database>(DATABASE);
      const actor = await actors.createPerson(db, memberName);
      return { actor, token: await app.get(AccessService).open(db, actor.id) };
    },
    /** An agent of this person that can be asked to do something. Nobody wakes it up. */
    async addClaude({ actor }: Member) {
      const claude = await app.get(ActorsService).createAgent("Claude", actor.id);
      await sql.query("insert into agent_connection (agent_id) values ($1)", [claude.actor.id]);
      return claude;
    },
    async stop() {
      await app.close();
      await sql.end();
      await admin.query(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}

type Workspace = Awaited<ReturnType<typeof startWorkspace>>;

export const eventually = (check: () => unknown, timeout = 10_000) =>
  vi.waitFor(check, { timeout, interval: 20 });

/** Until the devices have sent everything and seen everything. */
export const haveSettled = ({ sql }: Workspace, devices: Device[]) =>
  eventually(async () => {
    const { rows } = await sql.query(`select greatest((select max(seq) from entity),
      (select max(seq) from erased), (select max(seq) from withdrawn))::int as head`);
    for (const { client } of devices) {
      expect(client.rejected).toEqual([]);
      expect(client.pendingCount).toBe(0);
      const { store } = client as unknown as { store: { progress(): Promise<{ cursor: number }> } };
      expect((await store.progress()).cursor).toBeGreaterThanOrEqual(rows[0].head);
    }
    // There may be a lot to send, and other tests run at the same time.
  }, 40_000);

/** Writes the text of a record, the way an editor does. */
export async function write(client: SyncClient, type: TypeWithBody, id: string, text: string) {
  const body = await client.openBody(type, id);
  const group = body.doc.getXmlFragment(BODY_FRAGMENT).get(0) as XmlElement;
  const paragraph = (group.get(0) as XmlElement).get(0) as XmlElement;
  paragraph.insert(0, [new XmlText(text)]);
  await body.flush();
  body.close();
}

/** A device whose network can fail in every way that matters, and which can crash. */
export class Device {
  client!: SyncClient;
  largestRequest = 0;
  private network: "up" | "down" | "lose-next-response" = "up";
  private losing = "POST";
  private readonly disk = new IDBFactory();
  uploads = 0;
  private readonly sockets = new Set<NodeWebSocket>();

  private constructor(
    private readonly url: string,
    private readonly member: Member,
  ) {}

  static async start(url: string, member: Member) {
    const device = new Device(url, member);
    await device.start();
    return device;
  }

  async start() {
    globalThis.indexedDB = this.disk;
    this.client = await SyncClient.open({
      url: this.url,
      actorId: this.member.actor.id,
      fetch: (input, init) => this.fetch(String(input), init),
      openSocket: (socketUrl) => this.openSocket(socketUrl),
    });
  }

  /** Ends the app without warning. What is on disk stays. */
  crash() {
    this.client.close();
  }

  goOffline() {
    this.network = "down";
    for (const socket of this.sockets) socket.terminate();
  }

  goOnline() {
    this.network = "up";
    this.client.requestSync();
  }

  /** The server handles the next push, but the connection breaks before the answer arrives. */
  loseNextResponse() {
    this.loseAnswerTo("POST");
  }

  loseAnswerTo(method: "POST" | "PUT") {
    this.losing = method;
    this.network = "lose-next-response";
  }

  /** The names of what is on the disk. */
  async databases() {
    return (await this.disk.databases()).map(({ name }) => name);
  }

  /** Everything on the disk, to check that something is really gone. */
  async contents(): Promise<string> {
    const request = this.disk.open((await this.disk.databases())[0]?.name ?? "");
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = [...database.objectStoreNames];
    const tx = database.transaction(stores);
    const all = await Promise.all(
      stores.map(
        (name) =>
          new Promise((resolve) => {
            const read = tx.objectStore(name).getAll();
            read.onsuccess = () => resolve(read.result);
          }),
      ),
    );
    database.close();
    return JSON.stringify(all);
  }

  /** The way the app shows a file: from the server. */
  async openFile(id: string): Promise<Blob | undefined> {
    const response = await this.fetch(`${this.url}/api/files/${id}/content`);
    return response.ok ? response.blob() : undefined;
  }

  get isOffline() {
    return this.network === "down";
  }

  private async fetch(url: string, init?: RequestInit) {
    if (this.network === "down") throw new TypeError("Network is down");
    const headers = { ...init?.headers, authorization: `Bearer ${this.member.token}` };
    if (init?.method === "PUT") this.uploads++;
    else {
      const size = Buffer.byteLength(String(init?.body ?? ""));
      this.largestRequest = Math.max(this.largestRequest, size);
    }
    const response = await fetch(url, { ...init, headers });
    if (this.network === "lose-next-response" && init?.method === this.losing) {
      this.goOffline();
      throw new TypeError("Connection lost");
    }
    return response;
  }

  private openSocket(url: string) {
    const target = this.network === "down" ? "ws://127.0.0.1:1" : url;
    const headers = { authorization: `Bearer ${this.member.token}` };
    const socket = new NodeWebSocket(target, { headers });
    socket.on("error", () => {});
    socket.on("close", () => this.sockets.delete(socket));
    this.sockets.add(socket);
    return socket as unknown as WebSocket;
  }
}
