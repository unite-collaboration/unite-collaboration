import { Injectable } from "@nestjs/common";
import type { Entity, TaskStatus } from "@unite/contracts";
import { and, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { comment, document, entity, file, project, task } from "../database/schema.js";
import { toEntities } from "./entity-tables.js";

export interface TaskFilter {
  text?: string | undefined;
  status?: TaskStatus | undefined;
  projectId?: string | undefined;
  assigneeId?: string | undefined;
}

const LIMIT = 100;

/** Server-side reads. Browsers do not need them: they query their own synced copy. */
@Injectable()
export class EntitiesService {
  constructor(@InjectDatabase() private readonly db: Database) {}

  /** Finds deleted entities too, so that they can be inspected and restored. */
  async get(id: string): Promise<Entity | undefined> {
    return this.db.transaction(async (tx) => {
      const [found] = await toEntities(tx, await tx.select().from(entity).where(eq(entity.id, id)));
      return found;
    });
  }

  tasks({ text, status, projectId, assigneeId }: TaskFilter) {
    return this.find(
      task,
      and(
        text ? or(contains(task.title, text), contains(task.notes, text)) : undefined,
        status && eq(task.status, status),
        projectId ? eq(task.projectId, projectId) : undefined,
        assigneeId ? eq(task.assigneeId, assigneeId) : undefined,
      ),
    );
  }

  projects(text?: string) {
    return this.find(
      project,
      text ? or(contains(project.name, text), contains(project.notes, text)) : undefined,
    );
  }

  documents(title?: string) {
    return this.find(document, title ? contains(document.title, title) : undefined);
  }

  files({ text, targetId }: { text?: string | undefined; targetId?: string | undefined }) {
    return this.find(
      file,
      and(
        text ? or(contains(file.name, text), contains(file.description, text)) : undefined,
        targetId ? eq(file.targetId, targetId) : undefined,
      ),
    );
  }

  comments(targetId: string) {
    return this.find(comment, eq(comment.targetId, targetId));
  }

  /** Most recently changed first. */
  private find(
    table: typeof task | typeof project | typeof document | typeof file | typeof comment,
    condition: SQL | undefined,
  ) {
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ entity })
        .from(entity)
        .innerJoin(table, eq(table.id, entity.id))
        .where(and(isNull(entity.deletedAt), condition))
        .orderBy(desc(entity.seq))
        .limit(LIMIT);
      return toEntities(
        tx,
        rows.map((row) => row.entity),
      );
    });
  }
}

const contains = (column: Parameters<typeof ilike>[0], text: string) =>
  ilike(column, `%${text.replace(/[\\%_]/g, "\\$&")}%`);
