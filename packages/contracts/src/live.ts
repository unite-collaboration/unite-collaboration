import { z } from "zod";

/** A Yjs relative position: it stays with the text around it while others type. */
const position = z.record(z.string(), z.unknown());

/** What an actor is looking at. Humans and agents report it the same way. */
export const focusSchema = z.strictObject({
  entityId: z.uuid(),
  field: z.string().max(50).nullable(),
  activity: z.enum(["viewing", "editing"]),
  /** Text cursor in the body. Both ends are the same unless text is selected. */
  cursor: z.strictObject({ anchor: position, head: position }).optional(),
  /** Whether they have its page open, or have only picked it in a list. Whoever follows them opens it only then. */
  isOpen: z.boolean().optional(),
});

export type Focus = z.infer<typeof focusSchema>;

/**
 * The part of the app somebody has open, by its name in the address, such as `finances`. It never says
 * which record or conversation: only `focus` does, and only to those who may know.
 */
export const placeSchema = z.string().regex(/^[a-z-]{1,40}$/);

export interface Presence {
  /** One per browser tab or agent connection. */
  sessionId: string;
  actorId: string;
  focus: Focus | null;
  /** Null for agents, and for people who are looking at something else than unite. */
  place: string | null;
}

/** Messages the server sends on the live connection. */
export type LiveMessage =
  | { event: "welcome"; data: { sessionId: string; actorId: string } }
  | { event: "changed"; data: null }
  /** Everyone who is here. Sent once, after "welcome". */
  | { event: "presence"; data: Presence[] }
  /** Somebody came, moved on, or left. */
  | { event: "moved"; data: Presence }
  | { event: "left"; data: { sessionId: string } };
