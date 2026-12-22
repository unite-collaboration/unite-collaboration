import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { OnApplicationShutdown } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import { type Actor, focusSchema, type LiveMessage } from "@unite/contracts";
import { Subscription } from "rxjs";
import { WebSocket } from "ws";
import { ActorsService } from "../actors/actors.service.js";
import { readToken } from "../actors/credentials.js";
import { SyncService } from "../sync/sync.service.js";
import { PresenceService } from "./presence.service.js";

const HEARTBEAT_MS = 20_000;
const MAX_BACKLOG_BYTES = 4_000_000;
/** Close code clients take as "sign in again". */
const UNAUTHORIZED = 4401;
const TRY_AGAIN = 1013;

/** Tells clients that there is something to pull, and who is working on what. */
@WebSocketGateway({ path: "/api/live" })
export class LiveGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnApplicationShutdown
{
  private readonly sessions = new Map<WebSocket, { id: string; actorId: string; alive: boolean }>();
  private readonly subscriptions = new Subscription();
  private heartbeat: NodeJS.Timeout | undefined;

  constructor(
    private readonly actors: ActorsService,
    private readonly sync: SyncService,
    private readonly presence: PresenceService,
  ) {}

  afterInit() {
    this.subscriptions.add(
      this.sync.changes.subscribe(() => this.broadcast({ event: "changed", data: null })),
    );
    this.subscriptions.add(this.presence.changes.subscribe((message) => this.broadcast(message)));
    this.heartbeat = setInterval(() => {
      this.checkConnections();
      // If the database is away, the next round will do.
      this.checkAccess().catch(() => {});
    }, HEARTBEAT_MS);
  }

  async handleConnection(socket: WebSocket, request: IncomingMessage) {
    const token = readToken(request.headers);
    let actor: Actor | undefined;
    try {
      actor = token ? await this.actors.findByToken(token) : undefined;
    } catch {
      // Not a reason to sign out: the client tries again.
      return socket.close(TRY_AGAIN);
    }
    if (!actor) return socket.close(UNAUTHORIZED);
    if (socket.readyState !== WebSocket.OPEN) return;

    const session = { id: randomUUID(), actorId: actor.id, alive: true };
    this.sessions.set(socket, session);
    socket.on("pong", () => {
      session.alive = true;
    });
    send(socket, { event: "welcome", data: { sessionId: session.id, actorId: actor.id } });
    this.presence.enter(session.id, actor.id);
    send(socket, { event: "presence", data: this.presence.list() });
  }

  handleDisconnect(socket: WebSocket) {
    const session = this.sessions.get(socket);
    this.sessions.delete(socket);
    if (session) this.presence.leave(session.id);
  }

  @SubscribeMessage("focus")
  focus(@ConnectedSocket() socket: WebSocket, @MessageBody() body: unknown) {
    const session = this.sessions.get(socket);
    const focus = focusSchema.nullable().safeParse(body ?? null);
    if (session && focus.success) this.presence.focus(session.id, focus.data);
  }

  onApplicationShutdown() {
    clearInterval(this.heartbeat);
    this.subscriptions.unsubscribe();
  }

  private broadcast(message: LiveMessage) {
    const text = JSON.stringify(message);
    for (const socket of this.sessions.keys()) {
      // A connection that cannot keep up would pile up memory. It comes back and starts afresh.
      if (socket.bufferedAmount > MAX_BACKLOG_BYTES) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) socket.send(text);
    }
  }

  /** Drops connections that vanished without closing, such as a laptop that went to sleep. */
  private checkConnections() {
    for (const [socket, session] of this.sessions) {
      if (!session.alive) {
        socket.terminate();
        continue;
      }
      session.alive = false;
      socket.ping();
    }
  }

  /** Somebody may have lost their access while they were connected. */
  async checkAccess() {
    const disabled = new Set(
      (await this.actors.list()).filter((actor) => actor.disabled).map(({ id }) => id),
    );
    for (const [socket, { actorId }] of this.sessions) {
      if (disabled.has(actorId)) socket.close(UNAUTHORIZED);
    }
  }
}

function send(socket: WebSocket, message: LiveMessage) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}
