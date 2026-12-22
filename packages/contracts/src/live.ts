import { z } from "zod";

/** What an actor is looking at. Humans and agents report it the same way. */
export const focusSchema = z.strictObject({
  entityId: z.uuid(),
  field: z.string().max(50).nullable(),
  activity: z.enum(["viewing", "editing"]),
});

export type Focus = z.infer<typeof focusSchema>;

export interface Presence {
  /** One per browser tab or agent connection. */
  sessionId: string;
  actorId: string;
  focus: Focus | null;
}

/** Messages the server sends on the live connection. */
export type LiveMessage =
  | { event: "welcome"; data: { sessionId: string; actorId: string } }
  | { event: "changed"; data: null }
  | { event: "presence"; data: Presence[] };
