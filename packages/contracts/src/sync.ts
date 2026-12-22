import { z } from "zod";
import {
  type Actor,
  type CreateData,
  type Entity,
  type EntityType,
  entityDefinitions,
  entityTypes,
  type TypeWithBody,
  typesWithBody,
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

const envelope = z.discriminatedUnion("op", [
  z.strictObject({ ...target, op: z.literal("create"), data: z.unknown(), dates }),
  z.strictObject({ ...target, op: z.literal("update"), data: z.unknown(), dates }),
  z.strictObject({ ...target, op: z.literal("delete") }),
  z.strictObject({ ...target, op: z.literal("erase") }),
  z.strictObject({ ...target, op: z.literal("restore"), version: z.int().positive() }),
  z.strictObject({
    ...target,
    type: z.enum(typesWithBody),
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
  | (Target<T> & { op: "create"; data: CreateData<T>; dates?: Dates | undefined })
  | (Target<T> & { op: "update"; data: UpdateData<T>; dates?: Dates | undefined })
  | (Target<T> & { op: "delete" })
  /** Removes something in the trash for good. */
  | (Target<T> & { op: "erase" })
  | (Target<T> & { op: "restore"; version: number });

/** Text written in a body, as a Yjs update in Base64. */
export type EditMutation = Target<TypeWithBody> & {
  op: "edit";
  update: string;
  dates?: Dates | undefined;
};

export type Mutation = { [T in EntityType]: MutationOf<T> }[EntityType] | EditMutation;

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
