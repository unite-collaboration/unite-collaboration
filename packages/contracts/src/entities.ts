import { z } from "zod";

const id = z.uuid();
const line = z.string().max(500).regex(/\S/, "Must not be empty");
const longText = z.string().max(100_000);

export const taskStatuses = ["inbox", "next", "waiting", "someday", "done"] as const;
export type TaskStatus = (typeof taskStatuses)[number];

const projectFields = z.strictObject({
  name: line,
  notes: longText,
});

const taskFields = z.strictObject({
  title: line,
  status: z.enum(taskStatuses).describe("GTD list the task is on"),
  projectId: id.nullable(),
  assigneeId: id.nullable().describe("Actor responsible for the task"),
  dueOn: z.iso.date().nullable(),
  notes: longText,
});

const documentFields = z.strictObject({ title: line });

const commentFields = z.strictObject({
  targetId: id.describe("Entity the comment is about"),
  body: longText.regex(/\S/, "Must not be empty"),
});

/** Files are named after what is in them, so the same file is stored only once. */
export const hashSchema = z.string().regex(/^[0-9a-f]{64}$/, "Must be a SHA-256 hash in hex");
export const MAX_FILE_BYTES = 200 * 1024 * 1024;

const fileFields = z.strictObject({
  name: line,
  description: longText,
  targetId: id.nullable().describe("Task, project or document the file belongs to"),
  hash: hashSchema,
  size: z.int().nonnegative().max(MAX_FILE_BYTES),
  mimeType: z.string().max(200),
});

export interface EntityDataByType {
  project: z.infer<typeof projectFields>;
  task: z.infer<typeof taskFields>;
  document: z.infer<typeof documentFields>;
  file: z.infer<typeof fileFields>;
  comment: z.infer<typeof commentFields>;
}

/**
 * The fixed set of entities. `create` lists what a new entity may contain, `update` what may change
 * later. Defaults live outside the schemas: Zod would otherwise fill them in on partial updates and
 * overwrite existing values.
 */
export const entityDefinitions = {
  project: {
    create: projectFields.partial().required({ name: true }),
    update: projectFields.partial(),
    defaults: { notes: "" },
  },
  task: {
    create: taskFields.partial().required({ title: true }),
    update: taskFields.partial(),
    defaults: { status: "inbox", projectId: null, assigneeId: null, dueOn: null, notes: "" },
  },
  document: {
    create: documentFields,
    update: documentFields.partial(),
    defaults: {},
  },
  file: {
    create: fileFields.partial({ description: true, targetId: true }),
    // Other content is another file. That way every version of the history can still be opened.
    update: fileFields.pick({ name: true, description: true, targetId: true }).partial(),
    defaults: { description: "", targetId: null },
  },
  comment: {
    create: commentFields,
    update: commentFields.omit({ targetId: true }).partial(),
    defaults: {},
  },
} as const;

export type EntityType = keyof EntityDataByType;
export const entityTypes = Object.keys(entityDefinitions) as [EntityType, ...EntityType[]];

export type EntityData = EntityDataByType[EntityType];
export type CreateData<T extends EntityType> = z.input<(typeof entityDefinitions)[T]["create"]>;
export type UpdateData<T extends EntityType> = z.input<(typeof entityDefinitions)[T]["update"]>;

export interface Entity<T extends EntityType = EntityType> {
  id: string;
  type: T;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  deleted: boolean;
  data: EntityDataByType[T];
  /** What the server found out about a file. */
  content?: FileContent;
  /** Set on a comment that calls an agent. */
  request?: AgentRequest;
}

export interface FileContent {
  /**
   * "missing": still on the device of whoever added it. "waiting": uploaded, not read yet.
   * "failed": could not be read. The file itself is fine.
   */
  state: "missing" | "waiting" | "done" | "failed";
  /** The beginning of the text in the file, up to `EXCERPT_LENGTH`. */
  text: string;
  /** Whether there is a small picture of it. */
  preview: boolean;
}

/** Enough to search in without a connection, without every device loading every book. */
export const EXCERPT_LENGTH = 20_000;

/** Where a file can be opened. Works for files that are still being uploaded, too: see the app. */
export const fileUrl = (id: string) => `/api/files/${id}/content`;
export const previewUrl = (id: string) => `/api/files/${id}/preview`;

export interface AgentRequest {
  agentId: string;
  /** "waiting": the agent is being called. "called": it was, and has not started yet. */
  state: "waiting" | "called" | "working" | "done" | "failed";
  /** Why it failed, or why it takes longer. */
  problem: string | null;
  /** Where the agent's owner can watch it work. */
  sessionUrl: string | null;
}

export interface Actor {
  id: string;
  kind: "human" | "agent";
  name: string;
  /** The person an agent works for. It may do what they may do. */
  ownerId: string | null;
  /** Can no longer sign in. The name still appears in the history. */
  disabled: boolean;
}

/** How an actor is called on screen, such as "Anna's Claude". */
export function displayName(actor: Actor, actors: readonly Actor[]): string {
  const owner = actor.ownerId && actors.find(({ id }) => id === actor.ownerId);
  if (owner) return `${owner.name}'s ${actor.name}`;
  return actor.kind === "agent" ? `${actor.name} (agent)` : actor.name;
}

/** Whether a comment calls the agent of whoever wrote it. */
export const callsAgent = (text: string) => /(?<![\w@.])@claude\b/i.test(text);

/**
 * Types with a body: rich text that several people write at once. It is a Yjs document and travels as
 * updates that can be merged in any order, unlike fields, where the last change wins.
 */
export type TypeWithBody = "document";
export const hasBody = (type: EntityType): type is TypeWithBody => type === "document";

/** Name of the XML fragment inside the Yjs document. */
export const BODY_FRAGMENT = "body";
/**
 * What every body starts with: one empty paragraph, as a Yjs update in Base64. It has to be the same
 * bytes everywhere. If each editor created its own first paragraph, two people starting to write at
 * once would end up with two roots, and an editor shows only one.
 */
export const EMPTY_BODY =
  "AQcBAAcBBGJvZHkDCmJsb2NrR3JvdXAHAAEAAw5ibG9ja0NvbnRhaW5lcgcAAQEDCXBhcmFncmFwaCgAAQIPYmFja2dyb3VuZENvbG9yAXcHZGVmYXVsdCgAAQIJdGV4dENvbG9yAXcHZGVmYXVsdCgAAQINdGV4dEFsaWdubWVudAF3BGxlZnQoAAEBAmlkAXcFc3RhcnQA";

/** How the body is called wherever fields are listed. */
export const BODY_FIELD = "body";

/**
 * One entry in the history. Changes made in one go form a single entry, also when several people
 * work at the same time, so that it reads like a story and not like a log of key presses.
 */
export interface EntityVersion {
  version: number;
  operation: "create" | "update" | "delete" | "restore";
  /** Who took part, and which fields each of them changed. */
  changes: { actorId: string; fields: string[] }[];
  startedAt: string;
  endedAt: string;
  /** All fields as they were at the end. */
  data: EntityData;
}

export interface TextPart {
  text: string;
  kind: "same" | "added" | "removed";
  /** Who wrote it. Known for text added to a body. */
  actorId?: string;
}

export interface BlockChange {
  id: string;
  /** Kind of block, such as "paragraph" or "heading". */
  type: string;
  /** "formatted" and "moved" blocks have the same text as before. */
  kind: "added" | "removed" | "changed" | "formatted" | "moved";
  parts: TextPart[];
}

/** What a version changed compared to the one before. */
export interface VersionChanges {
  fields: { field: string; parts: TextPart[] }[];
  blocks: BlockChange[];
}
