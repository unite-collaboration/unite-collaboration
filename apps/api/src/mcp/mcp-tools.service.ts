import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type Entity,
  type EntityType,
  entityDefinitions,
  entityTypes,
  type Focus,
  focusSchema,
  hasBody,
  type Mutation,
  taskStatuses,
} from "@unite/contracts";
import { z } from "zod";
import { ActorsService } from "../actors/actors.service.js";
import {
  bodyChangeSchema,
  DocumentsService,
  OutdatedError,
} from "../documents/documents.service.js";
import { PresenceService } from "../live/presence.service.js";
import { EntitiesService } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";

const INSTRUCTIONS = `unite is a shared workspace for tasks, projects and documents. People and agents work in it at the same time.
You are a member with your own name. Everything you change appears at once on everyone's screen and is kept in the history under your name.
People see what you are looking at: reading or changing a record moves your focus there. Call focus to point at something, or before working on a record for longer.
Call who_is_here to see what others are looking at. If someone is editing a field, do not change that field. The body of a document is different: there, everyone can write at the same time.
Documents consist of blocks. Read them with get, then use edit_document to change only the blocks you mean to change.
Task statuses follow Getting Things Done: inbox (not yet sorted), next, waiting (on someone else), someday, done.`;

const id = z.uuid();
const target = { type: z.enum(entityTypes), id };

const json = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
});
const failure = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true });

@Injectable()
export class McpToolsService {
  constructor(
    private readonly actors: ActorsService,
    private readonly sync: SyncService,
    private readonly entities: EntitiesService,
    private readonly documents: DocumentsService,
    private readonly presence: PresenceService,
  ) {}

  serverFor(actor: Actor): McpServer {
    const server = new McpServer(
      { name: "unite", version: "0.0.0" },
      { instructions: INSTRUCTIONS },
    );
    this.presence.touchAgent(actor.id);
    this.addReadTools(server, actor);
    this.addPresenceTools(server, actor);
    for (const type of entityTypes) this.addWriteTools(server, actor, type);
    this.addEditTool(server, actor);
    this.addHistoryTools(server, actor);
    return server;
  }

  private addReadTools(server: McpServer, actor: Actor) {
    server.registerTool(
      "find_tasks",
      {
        description: "List tasks, most recently changed first (at most 100). Filters combine.",
        inputSchema: {
          text: z.string().optional().describe("Part of the title or notes"),
          status: z.enum(taskStatuses).optional(),
          projectId: id.optional(),
          assigneeId: id.optional(),
        },
        annotations: { readOnlyHint: true },
      },
      async (filter) => json(await this.entities.tasks(filter)),
    );
    server.registerTool(
      "find_projects",
      {
        description: "List projects, most recently changed first (at most 100).",
        inputSchema: { text: z.string().optional().describe("Part of the name or notes") },
        annotations: { readOnlyHint: true },
      },
      async ({ text }) => json(await this.entities.projects(text)),
    );
    server.registerTool(
      "find_documents",
      {
        description: "List documents, most recently changed first (at most 100).",
        inputSchema: { title: z.string().optional().describe("Part of the title") },
        annotations: { readOnlyHint: true },
      },
      async ({ title }) => json(await this.entities.documents(title)),
    );
    server.registerTool(
      "get",
      {
        description:
          "Read one record with its comments, and with its blocks if it is a document. Moves your focus to it.",
        inputSchema: { id },
        annotations: { readOnlyHint: true },
      },
      async ({ id }) => {
        const entity = await this.entities.get(id);
        if (!entity) return failure("The record does not exist");
        this.presence.touchAgent(actor.id, { entityId: id, field: null, activity: "viewing" });
        return json({
          ...(await this.withBlocks(entity)),
          comments: await this.entities.comments(id),
        });
      },
    );
  }

  private addPresenceTools(server: McpServer, actor: Actor) {
    server.registerTool(
      "who_is_here",
      {
        description: "List all members, with what those who are online are looking at or editing.",
        inputSchema: {},
        annotations: { readOnlyHint: true },
      },
      async () => {
        const present = this.presence.list();
        const members = await this.actors.list();
        return json(
          members.map((member) => ({
            ...member,
            you: member.id === actor.id,
            sessions: present
              .filter((session) => session.actorId === member.id)
              .map(({ focus }) => ({ focus: focus && describeFocus(focus) })),
          })),
        );
      },
    );
    server.registerTool(
      "focus",
      {
        description:
          "Show people what you are looking at or about to edit. Name a field to point at it.",
        inputSchema: focusSchema.omit({ cursor: true }).shape,
      },
      async (focus) => {
        if (!(await this.entities.get(focus.entityId))) return failure("The record does not exist");
        this.presence.touchAgent(actor.id, focus);
        return json({ focus });
      },
    );
  }

  private addWriteTools(server: McpServer, actor: Actor, type: EntityType) {
    const { create, update } = entityDefinitions[type];
    const withBody = hasBody(type);
    server.registerTool(
      `create_${type}`,
      {
        description: `Create a ${type}.`,
        inputSchema: withBody
          ? { ...create.shape, markdown: z.string().max(200_000).optional().describe("The text") }
          : create.shape,
      },
      async (input: object) => {
        const { markdown, ...data } = input as { markdown?: string };
        const entityId = randomUUID();
        const change = { id: randomUUID(), op: "create", type, entityId, data } as Mutation;
        const target = commentTarget(type, data) ?? entityId;
        const result = await this.write(actor, change, target, null);
        if (!markdown || "isError" in result) return result;
        await this.documents.change(actor.id, entityId, [{ action: "append", markdown }]);
        return this.show(entityId);
      },
    );
    server.registerTool(
      `update_${type}`,
      {
        description: `Change fields of a ${type}. Fields you leave out stay as they are.`,
        inputSchema: { id, ...update.shape },
      },
      async ({ id: entityId, ...data }: { id: string }) => {
        const change = { id: randomUUID(), op: "update", type, entityId, data } as Mutation;
        return this.write(actor, change, entityId, Object.keys(data)[0] ?? null);
      },
    );
  }

  private addEditTool(server: McpServer, actor: Actor) {
    server.registerTool(
      "edit_document",
      {
        description:
          "Write in the body of a document. People see your cursor and each block as it appears. Changes are applied in order.",
        inputSchema: { id, changes: z.array(bodyChangeSchema).min(1).max(50) },
      },
      async ({ id: documentId, changes }) => {
        const entity = await this.entities.get(documentId);
        if (!entity || !hasBody(entity.type)) return failure("The document does not exist");
        if (entity.deleted) return failure("The document was deleted");
        try {
          await this.documents.change(actor.id, documentId, changes);
        } catch (error) {
          if (!(error instanceof OutdatedError)) throw error;
          return failure(`${error.message}. Nothing was written. Read the document again.`);
        }
        return this.show(documentId);
      },
    );
  }

  private addHistoryTools(server: McpServer, actor: Actor) {
    server.registerTool(
      "history",
      {
        description:
          "List the history of a record, newest first: who changed what and when. Changes made in one go share an entry.",
        inputSchema: { id },
        annotations: { readOnlyHint: true },
      },
      async ({ id }) => json(await this.sync.history(id)),
    );
    server.registerTool(
      "compare",
      {
        description: "Show what a version changed: fields, and text with who wrote it.",
        inputSchema: { id, version: z.int().positive() },
        annotations: { readOnlyHint: true },
      },
      async ({ id, version }) => {
        const changes = await this.sync.changesIn(id, version);
        return changes ? json(changes) : failure("This version does not exist");
      },
    );
    server.registerTool(
      "restore",
      {
        description:
          "Bring a record back to an earlier version, also if it was deleted. This adds a new version, so it can be undone.",
        inputSchema: { ...target, version: z.int().positive() },
      },
      async ({ id: entityId, type, version }) =>
        this.write(
          actor,
          { id: randomUUID(), op: "restore", type, entityId, version },
          entityId,
          null,
        ),
    );
    server.registerTool(
      "delete",
      {
        description: "Delete a record. It stays in the history and can be restored.",
        inputSchema: target,
      },
      async ({ id: entityId, type }) =>
        this.write(actor, { id: randomUUID(), op: "delete", type, entityId }, entityId, null),
    );
  }

  private async show(entityId: string) {
    const entity = await this.entities.get(entityId);
    return entity ? json(await this.withBlocks(entity)) : failure("The record does not exist");
  }

  private async withBlocks(entity: Entity) {
    return hasBody(entity.type)
      ? { ...entity, blocks: await this.documents.read(entity.id) }
      : entity;
  }

  /** Shows the agent at work, then writes the same way a browser does. */
  private async write(actor: Actor, change: Mutation, focusId: string, field: string | null) {
    // A record about to be created has no place on screen yet, so there the focus follows the write.
    const show = () =>
      this.presence.touchAgent(actor.id, { entityId: focusId, field, activity: "editing" });
    const isNew = focusId === change.entityId && change.op === "create";
    if (!isNew && (await this.entities.get(focusId))) show();
    const [result] = await this.sync.push(actor.id, [change]);
    if (result?.status !== "applied") return failure(result?.reason ?? "Nothing was written");
    if (isNew) show();
    return this.show(change.entityId);
  }
}

/** The cursor means something to editors only. */
const describeFocus = ({ cursor: _, ...focus }: Focus) => focus;

function commentTarget(type: EntityType, data: object) {
  return type === "comment" && "targetId" in data ? String(data.targetId) : undefined;
}
