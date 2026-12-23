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
import { type Actor, focusSchema, type LiveMessage, placeSchema } from "@unite/contracts";
import { Subscription } from "rxjs";
import { WebSocket } from "ws";
import { type Access, AccessService } from "../accounts/access.service.js";
import { isFromElsewhere, readToken } from "../actors/credentials.js";
import { SyncService } from "../sync/sync.service.js";
import { PresenceService } from "./presence.service.js";

/** Whoever vanishes without a word is still shown for up to twice as long. */
const HEARTBEAT_MS = 10_000;
const MAX_BACKLOG_BYTES = 4_000_000;
/** Close code clients take as "sign in again". */
const UNAUTHORIZED = 4401;
const TRY_AGAIN = 1013;

interface Connection extends Access {
  /** Of this connection, for presence. Not the `sessionId`, which is that of the device. */
  id: string;
  alive: boolean;
}

/** Tells clients that there is something to pull, and who is working on what. */
@WebSocketGateway({ path: "/api/live" })
export class LiveGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnApplicationShutdown
{
  private readonly sessions = new Map<WebSocket, Connection>();
  private readonly subscriptions = new Subscription();
  private heartbeat: NodeJS.Timeout | undefined;

  constructor(
    private readonly access: AccessService,
    private readonly sync: SyncService,
    private readonly presence: PresenceService,
  ) {}

  afterInit() {
    this.subscriptions.add(
      this.sync.changes.subscribe(() => this.broadcast(() => ({ event: "changed", data: null }))),
    );
    this.subscriptions.add(this.presence.changes.subscribe((message) => this.broadcast(message)));
    // At once, if somebody was signed out here. The rest, such as `disable` on the server, below.
    this.subscriptions.add(
      this.access.endings.subscribe(() => void this.checkAccess().catch(() => {})),
    );
    this.heartbeat = setInterval(() => {
      this.checkConnections();
      // If the database is away, the next round will do.
      this.checkAccess().catch(() => {});
    }, HEARTBEAT_MS);
  }

  async handleConnection(socket: WebSocket, request: IncomingMessage) {
    if (isFromElsewhere(request.headers)) return socket.close(UNAUTHORIZED);
    const token = readToken(request.headers);
    let access: Access | undefined;
    try {
      access = token ? await this.access.find(token) : undefined;
    } catch {
      // Not a reason to sign out: the client tries again.
      return socket.close(TRY_AGAIN);
    }
    if (!access) return socket.close(UNAUTHORIZED);
    if (socket.readyState !== WebSocket.OPEN) return;

    const { actor, sessionId } = access;
    const session = { id: randomUUID(), actor, sessionId, alive: true };
    this.sessions.set(socket, session);
    socket.on("pong", () => {
      session.alive = true;
    });
    send(socket, { event: "welcome", data: { sessionId: session.id, actorId: actor.id } });
    this.presence.enter(session.id, actor);
    send(socket, { event: "presence", data: this.presence.list(actor) });
  }

  handleDisconnect(socket: WebSocket) {
    const session = this.sessions.get(socket);
    this.sessions.delete(socket);
    if (session) this.presence.leave(session.id);
  }

  @SubscribeMessage("focus")
  async focus(@ConnectedSocket() socket: WebSocket, @MessageBody() body: unknown) {
    const session = this.sessions.get(socket);
    const focus = focusSchema.nullable().safeParse(body ?? null);
    if (session && focus.success) {
      await this.presence.focus(session.id, session.actor, focus.data);
    }
  }

  @SubscribeMessage("place")
  place(@ConnectedSocket() socket: WebSocket, @MessageBody() body: unknown) {
    const session = this.sessions.get(socket);
    const place = placeSchema.nullable().safeParse(body ?? null);
    if (session && place.success) this.presence.place(session.id, place.data);
  }

  onApplicationShutdown() {
    clearInterval(this.heartbeat);
    this.subscriptions.unsubscribe();
  }

  private broadcast(messageFor: (reader: Actor) => LiveMessage) {
    for (const [socket, { actor }] of this.sessions) {
      // A connection that cannot keep up would pile up memory. It comes back and starts afresh.
      if (socket.bufferedAmount > MAX_BACKLOG_BYTES) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) send(socket, messageFor(actor));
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
    const open = [...this.sessions].map(([socket, { actor, sessionId }]) => ({
      socket,
      actorId: actor.id,
      sessionId,
    }));
    const ended = new Set(await this.access.endedAmong(open));
    for (const each of open) if (ended.has(each)) each.socket.close(UNAUTHORIZED);
  }
}

function send(socket: WebSocket, message: LiveMessage) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}
