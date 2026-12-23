import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type Entity,
  type EntityType,
  emailSchema,
  entityDefinitions,
  entityTypes,
  hasBody,
  type Mutation,
  originSchema,
  personNameSchema,
  type TextPartName,
  textPartsOf,
} from "@unite/contracts";
import { z } from "zod";
import { AccountsService } from "../accounts/accounts.service.js";
import { couldJoin } from "../accounts/members.js";
import { DocumentsService } from "../documents/documents.service.js";
import { EntitiesService, type KnownEntity } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { failure, json, splitFields } from "./answers.js";

/** More would keep the one who asks waiting for too long. */
const MAX_AT_ONCE = 50;

const text = z.string().max(200_000).optional();
/** Texts of a record, as Markdown. A meeting has three of them, everything else only `markdown`. */
export const textShape = { markdown: text.describe("The text. For a meeting, the notes.") };
export const meetingTextShape = {
  ...textShape,
  preparation: text.describe("Agenda and preparation of a meeting"),
  result: text.describe("What came out of a meeting"),
};
type Texts = { [Name in keyof typeof meetingTextShape]?: string | undefined };

export function textsOf(texts: Texts) {
  const all = { notes: texts.markdown, preparation: texts.preparation, result: texts.result };
  return Object.fromEntries(
    Object.entries(all).filter(([, value]) => value !== undefined),
  ) as Partial<Record<TextPartName, string>>;
}

const importable = entityTypes.filter(
  (type) => type !== "file" && type !== "settings" && type !== "notification",
);
const fields = z.record(z.string(), z.unknown());

type Result = { id?: string; done?: "created" | "updated"; error?: string };

/** For moving in from elsewhere, where one call for each record would take hours. */
@Injectable()
export class ImportToolsService {
  constructor(
    private readonly sync: SyncService,
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
    private readonly accounts: AccountsService,
  ) {}

  addTools(server: McpServer, actor: Actor) {
    server.registerTool(
      "create_member",
      {
        description:
          "Add somebody who has not signed in yet, so that they can already be responsible for tasks, attend meetings and be the author of something. Sends no email. Whoever first signs in with this address takes over. Answers with the member if there already is one with this address.",
        inputSchema: { email: emailSchema, name: personNameSchema },
      },
      async ({ email, name }) => {
        const member = await this.accounts.invite(email, name);
        const note = couldJoin(email)
          ? {}
          : {
              note: "As things are, nobody with this address can sign in: whoever runs the server has to add it to MEMBERS.",
            };
        return json({ ...member, ...note });
      },
    );
    server.registerTool(
      "create_many",
      {
        description:
          'Create up to 50 records of any type, in order. If there already is one with the same externalId, it is updated instead, so the same call can be repeated. They can point to each other: give one a ref such as "acme", and write "$acme" instead of its id in any record of the same call, also in a mention such as [Acme](unite:company/$acme). "$" and an externalId works in the same way, also for what came in with an earlier call. Answers with the id of each, or why it was refused. The others are written anyway.',
        inputSchema: {
          importId: originSchema.shape.importId,
          records: z
            .array(
              z.strictObject({
                ref: z.string().min(1).max(100).optional(),
                type: z.enum(importable),
                data: fields.describe(
                  "The same fields as in create_<type>, also createdAt, updatedAt, externalId, sourceUrl and createdById",
                ),
                ...meetingTextShape,
              }),
            )
            .min(1)
            .max(MAX_AT_ONCE),
        },
      },
      async ({ records, importId }) => {
        const names = records.map(({ data }) => nameOf(data));
        const known = await this.entities.byExternalId(actor, names.filter(isText));
        const planned = records.map((record, index) => {
          const before = known.get(names[index] ?? "");
          return { ...record, before, entityId: before?.id ?? randomUUID() };
        });
        const ids = new Map<string, string>();
        for (const [index, { ref, entityId }] of planned.entries()) {
          for (const name of new Set([ref, names[index]].filter(isText))) {
            if (ids.has(name)) {
              return failure(
                `Two records have the same ref or externalId "${name}". Nothing was written`,
              );
            }
            ids.set(name, entityId);
          }
        }
        await this.addEarlier(actor, planned, ids);
        const results: object[] = [];
        for (const { ref, type, data, before, entityId, ...texts } of planned) {
          const { externalId } = data;
          const known = { ...(ref && { ref }), ...(isText(externalId) && { externalId }), type };
          const values = { ...withIds(data, ids), ...(importId && { importId }) };
          const result = before
            ? await this.renew(actor, type, before, values, withMentions(texts, ids))
            : await this.create(actor, type, entityId, values, withMentions(texts, ids));
          results.push({ ...known, ...result });
        }
        return json(results);
      },
    );
    server.registerTool(
      "update_many",
      {
        description:
          'Change up to 50 records, each by its id or its externalId, for example to connect in a second pass what came in with a first one. "$" and an externalId stands for the id of that record. A text you give replaces the one that was there. Answers for each what became of it.',
        inputSchema: {
          records: z
            .array(
              z.strictObject({
                id: z.uuid().optional(),
                externalId: z.string().optional(),
                data: fields.default({}).describe("The same fields as in update_<type>"),
                ...meetingTextShape,
              }),
            )
            .min(1)
            .max(MAX_AT_ONCE),
        },
      },
      async ({ records }) => {
        const names = records.map(({ externalId }) => externalId).filter(isText);
        const known = await this.entities.byExternalId(actor, names);
        const ids = new Map([...known].map(([name, { id }]) => [name, id]));
        await this.addEarlier(actor, records, ids);
        const results: object[] = [];
        for (const { id, externalId, data, ...texts } of records) {
          const named = { ...(id && { id }), ...(externalId && { externalId }) };
          const entityId = id ?? (externalId && known.get(externalId)?.id);
          const entity = entityId && (await this.entities.get(actor, entityId));
          if (!entity || entity.deleted) {
            results.push({ ...named, error: "The record does not exist" });
            continue;
          }
          const values = withIds(data, ids);
          const result = await this.change(actor, entity, values, withMentions(texts, ids));
          results.push({ ...named, ...result });
        }
        return json(results);
      },
    );
    server.registerTool(
      "remove_import",
      {
        description:
          "Take back everything that came in with one importId, by moving it to the trash. Nothing else is touched. Use it only if somebody asks for it.",
        inputSchema: { importId: originSchema.shape.importId.unwrap() },
        annotations: { destructiveHint: true },
      },
      async ({ importId }) => json({ removed: await this.sync.removeImport(actor, importId) }),
    );
  }

  /** What "$" points to, but is not in this call. */
  private async addEarlier(actor: Actor, records: object[], ids: Map<string, string>) {
    const names = [...JSON.stringify(records).matchAll(/"\$((?:[^"\\]|\\.)+)"|\/\$([^)\s"\\]+)\)/g)]
      .map(([, value, mentioned]) => (value ? JSON.parse(`"${value}"`) : (mentioned ?? "")))
      .filter((name: string) => name && !ids.has(name));
    const earlier = await this.entities.byExternalId(actor, [...new Set<string>(names)]);
    for (const [name, { id }] of earlier) ids.set(name, id);
  }

  private async create(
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
    // Without any date, being part of an import is what makes it no news.
    const { createdAt } = split.dates;
    const isSilent = split.origin.importId || split.origin.createdById;
    const dates = createdAt || !isSilent ? split.dates : { updatedAt: new Date().toISOString() };
    const error = await this.fill(actor, type, entityId, texts, dates);
    return { id: entityId, done: "created", ...(error && { error }) };
  }

  /** It came in before. Whatever is new about it is taken over, also if it is in the trash by now. */
  private async renew(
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

  private async change(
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
  private async fill(
    actor: Actor,
    type: EntityType,
    entityId: string,
    given: Texts,
    dates: { createdAt?: string | undefined; updatedAt?: string | undefined },
  ) {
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

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";
const nameOf = ({ externalId }: Record<string, unknown>) =>
  isText(externalId) ? externalId : undefined;

/** Only in links, so that a title may start with a dollar. */
const withIds = (data: Record<string, unknown>, ids: ReadonlyMap<string, string>) =>
  Object.fromEntries(
    Object.entries(data).map(([field, value]) => {
      const isLink = field.endsWith("Id") && isText(value) && value.startsWith("$");
      return [field, isLink ? (ids.get(value.slice(1)) ?? value) : value];
    }),
  );

const withMentions = (texts: Texts, ids: ReadonlyMap<string, string>): Texts =>
  Object.fromEntries(
    Object.entries(texts).map(([part, text]) => [
      part,
      text?.replace(/\(unite:([a-z_]+)\/\$([^)\s]+)\)/g, (whole, type, name) =>
        ids.has(name) ? `(unite:${type}/${ids.get(name)})` : whole,
      ),
    ]),
  );
