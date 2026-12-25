import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { entity, notification } from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";

/** What people do with an entry of their inbox without opening unite: from a notification of their device. */
@Injectable()
export class InboxService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
  ) {}

  async finish(actorId: string, id: string) {
    await this.find(actorId, id);
    await this.push(actorId, finished(id));
  }

  /** Whoever answers has dealt with it. */
  async reply(actorId: string, id: string, body: string) {
    const { aboutId, type } = await this.find(actorId, id);
    const answer =
      type === "conversation"
        ? { type: "message", data: { conversationId: aboutId, body } }
        : { type: "comment", data: { targetId: aboutId, body } };
    await this.push(actorId, { op: "create", entityId: randomUUID(), ...answer });
    await this.push(actorId, finished(id));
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
    if (!found) throw new NotFoundException();
    return found;
  }
}

const finished = (id: string) => ({
  op: "update",
  type: "notification",
  entityId: id,
  data: { done: true },
});
