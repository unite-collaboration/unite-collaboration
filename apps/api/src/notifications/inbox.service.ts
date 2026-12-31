import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { entity, message, notification, participant } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";

/**
 * What people do with an entry of their inbox without opening unite: from a notification of their device. For a message, it has
 * the id of how they take part in the conversation, see `message_alert`.
 */
@Injectable()
export class InboxService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
  ) {}

  async finish(actorId: string, id: string) {
    const { finished } = await this.find(actorId, id);
    await this.push(actorId, finished);
  }

  /** Whoever answers has dealt with it. */
  async reply(actorId: string, id: string, body: string) {
    const { aboutId, type, finished } = await this.find(actorId, id);
    const answer =
      type === "conversation"
        ? { type: "message", data: { conversationId: aboutId, body } }
        : { type: "comment", data: { targetId: aboutId, body } };
    await this.push(actorId, { op: "create", entityId: randomUUID(), ...answer });
    await this.push(actorId, finished);
  }

  private async push(actorId: string, change: object) {
    const [result] = await this.sync.push(actorId, [{ id: randomUUID(), ...change }]);
    if (result?.status === "rejected") throw new BadRequestException(result.reason);
  }

  /** Nobody learns whether there is an entry in the inbox of somebody else. */
  private async find(actorId: string, id: string) {
    const [found] = await this.db
      .select({ aboutId: notification.aboutId, type: entity.type })
      .from(notification)
      .innerJoin(entity, eq(entity.id, notification.aboutId))
      .where(
        and(
          eq(notification.id, id),
          eq(notification.recipientId, actorId),
          isNull(entity.deletedAt),
        ),
      );
    if (!found) return this.findConversation(actorId, id);
    const finished = { op: "update", type: "notification", entityId: id, data: { done: true } };
    return { ...found, finished };
  }

  /** Dealing with messages is having read what is there now. */
  private async findConversation(actorId: string, id: string) {
    const [found] = await this.db
      .select({ aboutId: participant.conversationId })
      .from(participant)
      .innerJoin(entity, eq(entity.id, participant.id))
      .where(
        and(eq(participant.id, id), eq(participant.actorId, actorId), isNull(entity.deletedAt)),
      );
    if (!found) throw new NotFoundException();
    const [latest] = await this.db
      .select({ at: entity.createdAt })
      .from(message)
      .innerJoin(entity, eq(entity.id, message.id))
      .where(and(eq(message.conversationId, found.aboutId), isNull(entity.deletedAt)))
      .orderBy(desc(entity.createdAt))
      .limit(1);
    const readAt = (latest?.at ?? new Date()).toISOString();
    const finished = { op: "update", type: "participant", entityId: id, data: { readAt } };
    return { ...found, type: "conversation" as const, finished };
  }
}
