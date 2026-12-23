import { z } from "zod";
import {
  type Actor,
  type CreateData,
  type Entity,
  type EntityType,
  entityDefinitions,
  entityTypes,
  typesWithDoc,
  type UpdateData,
} from "./entities.js";

const target = { id: z.uuid(), type: z.enum(entityTypes), entityId: z.uuid() };

const moment = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);

/**
 * When something was created and last changed, for what comes from elsewhere and is older than its entry
 * here. Otherwise it is now. A day alone means its beginning in UTC.
 */
export const datesSchema = z.strictObject({
  createdAt: moment
    .optional()
    .describe(
      "When it was really created, if that was not now, such as 2021-03-31 or 2021-03-31T09:30:00Z. A new record with it is not news to anyone.",
    ),
  updatedAt: moment
    .optional()
    .describe("When it was really changed last, if that was not now. Not before createdAt."),
});
export type Dates = z.infer<typeof datesSchema>;
const dates = datesSchema.optional();

const ownOrigin = {
  externalId: z
    .string()
    .min(1)
    .max(500)
    .nullable()
    .optional()
    .describe("What it is called where it comes from. No two records can have the same."),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(2_000)
    .nullable()
    .optional()
    .describe("Where it can be seen there"),
};
/** Where a record comes from, if it was not made here. */
export const originSchema = z.strictObject({
  ...ownOrigin,
  createdById: z
    .uuid()
    .optional()
    .describe(
      "Member who really made it, if that was not you. Needs an importId then. The history still says who added it.",
    ),
  importId: z
    .string()
    .min(1)
    .max(200)
    .optional()
    .describe("Name of the import it belongs to, so that all of it can be taken back at once"),
});
export type Origin = z.infer<typeof originSchema>;
/** Who made something and how it got here does not change any more. */
export const laterOriginSchema = z.strictObject(ownOrigin);

const envelope = z.discriminatedUnion("op", [
  z.strictObject({
    ...target,
    op: z.literal("create"),
    data: z.unknown(),
    dates,
    origin: originSchema.optional(),
  }),
  z.strictObject({
    ...target,
    op: z.literal("update"),
    data: z.unknown(),
    dates,
    origin: laterOriginSchema.optional(),
  }),
  z.strictObject({ ...target, op: z.literal("delete") }),
  z.strictObject({ ...target, op: z.literal("erase") }),
  z.strictObject({
    ...target,
    op: z.literal("restore"),
    version: z.int().positive(),
    /** Comes back because of this import, and belongs to it from now on. */
    importId: originSchema.shape.importId,
  }),
  z.strictObject({
    ...target,
    type: z.enum(typesWithDoc),
    op: z.literal("edit"),
    update: z.base64().max(20_000_000),
    dates,
  }),
]);

interface Target<T extends EntityType> {
  /** Identifies the mutation, so that sending it twice applies it once. */
  id: string;
  type: T;
  entityId: string;
}

export type MutationOf<T extends EntityType> =
  | (Target<T> & {
      op: "create";
      data: CreateData<T>;
      dates?: Dates | undefined;
      origin?: Origin | undefined;
    })
  | (Target<T> & {
      op: "update";
      data: UpdateData<T>;
      dates?: Dates | undefined;
      origin?: Origin | undefined;
    });

/** What works in the same way for every type. */
export type CommonMutation = Target<EntityType> &
  (
    | { op: "delete" }
    /** Removes something in the trash for good. */
    | { op: "erase" }
    | { op: "restore"; version: number; importId?: string | undefined }
  );

/** Text written in a body, as a Yjs update in Base64. */
export type EditMutation = Target<(typeof typesWithDoc)[number]> & {
  op: "edit";
  update: string;
  dates?: Dates | undefined;
};

export type Mutation =
  { [T in EntityType]: MutationOf<T> }[EntityType] | CommonMutation | EditMutation;

export function parseMutation(input: unknown): Mutation {
  const mutation = envelope.parse(input);
  if (mutation.op !== "create" && mutation.op !== "update") return mutation;
  const data = entityDefinitions[mutation.type][mutation.op].parse(mutation.data);
  return { ...mutation, data } as Mutation;
}

/**
 * Only the id is checked for the whole batch. Everything else is checked per mutation, so that one
 * bad mutation is rejected without blocking those queued behind it.
 */
export const pushRequestSchema = z.object({
  mutations: z.array(z.looseObject({ id: z.uuid() })).max(200),
});

export type MutationResult =
  { id: string; status: "applied" } | { id: string; status: "rejected"; reason: string };

export interface PushResponse {
  results: MutationResult[];
}

export const pullQuerySchema = z.object({
  epoch: z.uuid().optional(),
  cursor: z.coerce.number().int().nonnegative().default(0),
});

export interface PullResponse {
  /** Changes when the database was restored from a backup. */
  epoch: string;
  /** The client must drop what it has: this response starts from the beginning. */
  reset: boolean;
  cursor: number;
  more: boolean;
  entities: Entity[];
  /** Entities that are gone for good, by id. */
  erased: string[];
  /** Yjs updates to bodies, in Base64. */
  edits: { entityId: string; update: string }[];
  actors: Actor[];
}

/**
 * Why the server answers with 401. Only if somebody took this access away, the device removes its copy.
 * Without it, signing in again is enough, and what was not sent yet has to stay.
 */
export const refusalSchema = z.object({ accessEnded: z.literal(true) });
export type Refusal = z.infer<typeof refusalSchema>;
