import "reflect-metadata";
import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import type { Actor } from "@unite/contracts";
import { SyncClient } from "@unite/sync";
import { IDBFactory } from "fake-indexeddb";
import pg from "pg";
import { WebSocket as NodeWebSocket } from "ws";
import { ActorsService } from "../src/actors/actors.service.js";
import { createApp } from "../src/app.js";

const SERVER = process.env.DATABASE_URL ?? "postgresql://unite:unite@127.0.0.1:5432/unite";

export type Member = Awaited<ReturnType<ActorsService["create"]>>;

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
    url,
    sql,
    addMember: (kind: Actor["kind"], memberName: string) =>
      app.get(ActorsService).create(kind, memberName),
    async stop() {
      await app.close();
      await sql.end();
      await admin.query(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}

/** A device whose network can fail in every way that matters, and which can crash. */
export class Device {
  client!: SyncClient;
  largestRequest = 0;
  private network: "up" | "down" | "lose-next-response" = "up";
  private readonly disk = new IDBFactory();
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
    this.network = "lose-next-response";
  }

  get isOffline() {
    return this.network === "down";
  }

  private async fetch(url: string, init?: RequestInit) {
    if (this.network === "down") throw new TypeError("Network is down");
    const headers = { ...init?.headers, authorization: `Bearer ${this.member.token}` };
    const size = Buffer.byteLength(String(init?.body ?? ""));
    this.largestRequest = Math.max(this.largestRequest, size);
    const response = await fetch(url, { ...init, headers });
    if (this.network === "lose-next-response" && init?.method === "POST") {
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
