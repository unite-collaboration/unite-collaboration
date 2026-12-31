import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type Dates,
  type Entity,
  type EntityType,
  entityDefinitions,
  entityTypes,
  hasBody,
  type Mutation,
  type TextPartName,
  textPartsOf,
} from "@unite/contracts";
import { z } from "zod";
import { DocumentsService } from "../documents/documents.service.js";
import { EntitiesService, type KnownEntity } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { splitFields } from "./answers.js";

const text = z.string().max(200_000).optional();
/** Texts of a record, as Markdown. A meeting has three of them, everything else only `markdown`. */
export const textShape = { markdown: text.describe("The text. For a meeting, the notes.") };
export const meetingTextShape = {
  ...textShape,
  preparation: text.describe("Agenda and preparation of a meeting"),
  result: text.describe("What came out of a meeting"),
};
export type Texts = { [Name in keyof typeof meetingTextShape]?: string | undefined };

export function textsOf(texts: Texts) {
  const all = { notes: texts.markdown, preparation: texts.preparation, result: texts.result };
  return Object.fromEntries(
    Object.entries(all).filter(([, value]) => value !== undefined),
  ) as Partial<Record<TextPartName, string>>;
}

const importable = entityTypes.filter(
  (type) =>
    ![
      "file",
      "settings",
      "notification",
      "view",
      "run",
      // These are code, and not something to be listed.
      "template",
      "design_system",
    ].includes(type),
) as [EntityType, ...EntityType[]];
export const fields = z.record(z.string(), z.unknown());
/** One of many that come in at once. */
export const newRecordSchema = z.strictObject({
  ref: z.string().min(1).max(100).optional(),
  type: z.enum(importable),
  data: fields.describe(
    "The same fields as in create_<type>, also createdAt, updatedAt, externalId, sourceUrl and createdById",
  ),
  ...meetingTextShape,
});

export type Result = { id?: string; done?: "created" | "updated"; error?: string };

/** Writes what comes from elsewhere, one record at a time, and says why if one is refused. */
@Injectable()
export class RecordWriter {
  constructor(
    private readonly sync: SyncService,
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
  ) {}

  /** What "$" points to, but is not in this call. */
  async addEarlier(actor: Actor, records: readonly object[], ids: Map<string, string>) {
    // Names have an end, as looking for it from every "$" to the end of the file would take forever.
    const names = [
      ...JSON.stringify(records).matchAll(
        /"\$((?:[^"\\]|\\.)+)"|\(unite:[a-z_]{1,30}\/\$([^)\s"\\]{1,500})\)/g,
      ),
    ]
      .map(([, value, mentioned]) => (value ? JSON.parse(`"${value}"`) : (mentioned ?? "")))
      .filter((name: string) => name && !ids.has(name));
    const earlier = await this.entities.byExternalId(actor, [...new Set<string>(names)]);
    for (const [name, { id }] of earlier) ids.set(name, id);
  }

  async create(
    actor: Actor,
    type: EntityType,
    entityId: string,
    fields: Record<string, unknown>,
    texts: Texts,
  ): Promise<Result> {
    const split = splitFields(fields);
    const change = { id: randomUUID(), op: "create", type, entityId, ...split } as Mutation;
    const [result] = await this.sync.push(actor.id, [change]);
    if (result?.status !== "applied") return { error: result?.reason ?? "Nothing was written" };
    const error = await this.fill(actor, type, entityId, texts, datesOfText(fields));
    return { id: entityId, done: "created", ...(error && { error }) };
  }

  /** It came in before. Whatever is new about it is taken over, also if it is in the trash by now. */
  async renew(
    actor: Actor,
    type: EntityType,
    before: KnownEntity,
    fields: Record<string, unknown>,
    texts: Texts,
  ): Promise<Result> {
    if (before.type !== type) {
      return { error: `There is a ${before.type} with this externalId already` };
    }
    if (before.deletedAt) {
      const { version, id: entityId } = before;
      const { importId } = splitFields(fields).origin;
      const id = randomUUID();
      const change: Mutation = { id, op: "restore", type, entityId, version, importId };
      const [result] = await this.sync.push(actor.id, [change]);
      if (result?.status !== "applied") return { error: result?.reason ?? "Nothing was written" };
    }
    const entity = await this.entities.get(actor, before.id);
    if (!entity) return { error: "The record does not exist" };
    return this.change(actor, entity, fields, texts);
  }

  async change(
    actor: Actor,
    entity: Entity,
    fields: Record<string, unknown>,
    texts: Texts,
  ): Promise<Result> {
    const { type, id: entityId } = entity;
    const { data, dates, origin } = splitFields(fields);
    const { createdById: _author, importId: _import, ...laterOrigin } = origin;
    const now = entity.data as unknown as Record<string, unknown>;
    const allowed = Object.keys(entityDefinitions[type].update.shape);
    // Such as what a comment is about. The same value as before is no reason to refuse the rest.
    const fixed = Object.keys(data).filter(
      (field) => !allowed.includes(field) && data[field] !== now[field] && field in now,
    );
    if (fixed.length) return { id: entityId, error: `${fixed.join(", ")} cannot change any more` };
    const changes = Object.fromEntries(
      Object.entries(data).filter(([field]) => allowed.includes(field) || !(field in now)),
    );
    // Whoever changes much at once means it for later, not as news for everybody.
    const quiet = { ...dates, updatedAt: dates.updatedAt ?? new Date().toISOString() };
    const isEmpty = !Object.keys({ ...changes, ...dates, ...laterOrigin }).length;
    if (!isEmpty) {
      const change = {
        id: randomUUID(),
        op: "update",
        type,
        entityId,
        data: changes,
        dates: quiet,
        origin: laterOrigin,
      } as Mutation;
      const [result] = await this.sync.push(actor.id, [change]);
      if (result?.status !== "applied") {
        return { id: entityId, error: result?.reason ?? "Nothing was written" };
      }
    }
    const error = await this.fill(actor, type, entityId, texts, quiet);
    return { id: entityId, done: "updated", ...(error && { error }) };
  }

  /** Returns what went wrong. */
  async fill(actor: Actor, type: EntityType, entityId: string, given: Texts, dates: Dates) {
    const texts = textsOf(given);
    const parts: readonly string[] = textPartsOf(type);
    const unknown = Object.keys(texts).find((part) => !parts.includes(part));
    if (unknown)
      return unknown === "notes" ? `A ${type} has no text` : `A ${type} has no ${unknown}`;
    if (!hasBody(type)) return undefined;
    try {
      await this.documents.fill(actor, type, entityId, texts, dates);
      return undefined;
    } catch (error) {
      console.error("The text of a record could not be written:", error);
      return "The record is there, but its text could not be written";
    }
  }
}

export const isText = (value: unknown): value is string =>
  typeof value === "string" && value !== "";
export const nameOf = ({ externalId }: Record<string, unknown>) =>
  isText(externalId) ? externalId : undefined;

/** Only in links, so that a title may start with a dollar. */
export const withIds = (data: Record<string, unknown>, ids: ReadonlyMap<string, string>) =>
  Object.fromEntries(
    Object.entries(data).map(([field, value]) => {
      const isLink = field.endsWith("Id") && isText(value) && value.startsWith("$");
      return [field, isLink ? (ids.get(value.slice(1)) ?? value) : value];
    }),
  );

export const mentionById = (text: string, ids: ReadonlyMap<string, string>) =>
  text.replace(/\(unite:([a-z_]{1,30})\/\$([^)\s]{1,500})\)/g, (whole, type, name) =>
    ids.has(name) ? `(unite:${type}/${ids.get(name)})` : whole,
  );

export const withMentions = (texts: Texts, ids: ReadonlyMap<string, string>): Texts =>
  Object.fromEntries(
    Object.entries(texts).map(([part, text]) => [part, text && mentionById(text, ids)]),
  );

/** Without any date, being part of an import is what makes a new text no news. */
export function datesOfText(fields: Record<string, unknown>): Dates {
  const { dates, origin } = splitFields(fields);
  const isSilent = origin.importId || origin.createdById;
  return dates.createdAt || !isSilent ? dates : { updatedAt: new Date().toISOString() };
}
