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

const commentFields = z.strictObject({
  targetId: id.describe("Entity the comment is about"),
  body: longText.regex(/\S/, "Must not be empty"),
});

export interface EntityDataByType {
  project: z.infer<typeof projectFields>;
  task: z.infer<typeof taskFields>;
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
}

export interface Actor {
  id: string;
  kind: "human" | "agent";
  name: string;
}

export interface EntityVersion {
  version: number;
  operation: "create" | "update" | "delete" | "restore";
  actorId: string;
  at: string;
  /** Fields that differ from the version before. */
  changed: string[];
  /** All fields as they were after this version. */
  data: EntityData;
}
