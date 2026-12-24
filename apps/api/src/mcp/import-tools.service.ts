import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Injectable } from "@nestjs/common";
import { type Actor, emailSchema, originSchema, personNameSchema } from "@unite/contracts";
import { z } from "zod";
import { AccountsService } from "../accounts/accounts.service.js";
import { couldJoin } from "../accounts/members.js";
import { EntitiesService } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { failure, json } from "./answers.js";
import {
  fields,
  isText,
  meetingTextShape,
  nameOf,
  newRecordSchema,
  RecordWriter,
  withIds,
  withMentions,
} from "./record-writer.service.js";

/** More would keep the one who asks waiting for too long. */
const MAX_AT_ONCE = 50;

/** For moving in from elsewhere, where one call for each record would take hours. */
@Injectable()
export class ImportToolsService {
  constructor(
    private readonly sync: SyncService,
    private readonly entities: EntitiesService,
    private readonly writer: RecordWriter,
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
          'Create up to 50 records of any type, in order. If there already is one with the same externalId, it stays as it is, so the same call can be repeated: see onConflict. They can point to each other: give one a ref such as "acme", and write "$acme" instead of its id in any record of the same call, also in a mention such as [Acme](unite:company/$acme). "$" and an externalId works in the same way, also for what came in with an earlier call. Answers with the id of each, or why it was refused. The others are written anyway.',
        inputSchema: {
          importId: originSchema.shape.importId,
          records: z.array(newRecordSchema).min(1).max(MAX_AT_ONCE),
          onConflict: z
            .enum(["skip", "update", "error"])
            .default("skip")
            .describe(
              "What happens if there already is a record with the same externalId. skip leaves it as it is, update replaces its fields and texts with what you give, and error writes nothing at all. One in the trash comes back with what you give.",
            ),
        },
      },
      async ({ records, importId, onConflict }) => {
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
        const isThere = ({ before }: (typeof planned)[number]) => before && !before.deletedAt;
        const taken = planned.filter(isThere).map(({ data }) => nameOf(data));
        if (onConflict === "error" && taken.length) {
          return failure(
            `There already is a record with the externalId ${taken.map((name) => `"${name}"`).join(", ")}. Nothing was written`,
          );
        }
        await this.writer.addEarlier(actor, planned, ids);
        const results: object[] = [];
        for (const each of planned) {
          const { ref, type, data, before, entityId, ...texts } = each;
          const { externalId } = data;
          const known = { ...(ref && { ref }), ...(isText(externalId) && { externalId }), type };
          if (onConflict === "skip" && isThere(each)) {
            results.push({
              ...known,
              id: entityId,
              // Somebody may have called something else the same.
              ...(before?.type === type
                ? { done: "skipped" }
                : { error: `There is a ${before?.type} with this externalId already` }),
            });
            continue;
          }
          const values = { ...withIds(data, ids), ...(importId && { importId }) };
          const result = before
            ? await this.writer.renew(actor, type, before, values, withMentions(texts, ids))
            : await this.writer.create(actor, type, entityId, values, withMentions(texts, ids));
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
        await this.writer.addEarlier(actor, records, ids);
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
          const result = await this.writer.change(actor, entity, values, withMentions(texts, ids));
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
}
