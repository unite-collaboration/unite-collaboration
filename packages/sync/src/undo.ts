import type { EntityData, EntityType } from "@unite/contracts";

type Values = Record<string, unknown>;

/** One change somebody has made, with what is needed to take it back. */
export type Change = { type: EntityType; entityId: string } & (
  | { op: "create" | "delete" }
  | { op: "update"; before: Values; after: Values }
);

/** What others have been told already, or what nobody did on purpose. */
const lasting: ReadonlySet<EntityType> = new Set([
  "notification",
  "conversation",
  "participant",
  "message",
  "comment",
  "run",
  "transcript",
]);

/** An invoice that is out, or taken back, stays that way. */
const isFinal = (change: Change) =>
  change.type === "invoice" &&
  change.op === "update" &&
  ["issued", "cancelled"].includes(String(change.after.status)) &&
  // To take back that it is paid is nothing special.
  !(change.after.status === "issued" && change.before.status === "paid");

const MAX_STEPS = 50;
/** What comes this close together was one press of a button. */
const TOGETHER_MS = 300;
/** Whoever goes on typing in the same field is still doing the same. */
const TYPING_MS = 5_000;

export const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isSameField = (a: Change | undefined, b: Change) =>
  a?.op === "update" &&
  b.op === "update" &&
  a.entityId === b.entityId &&
  isSame(Object.keys(a.after), Object.keys(b.after));

/**
 * What this person has done since the app was opened, so that they can take back several steps. The text of a document has its own
 * way to do that.
 */
export class UndoSteps {
  private done: Change[][] = [];
  private undone: Change[][] = [];
  private last = 0;

  note(change: Change, now = Date.now()) {
    if (lasting.has(change.type)) return;
    if (isFinal(change)) {
      // What led to it is on paper now.
      this.done = [];
      this.undone = [];
      return;
    }
    const step = this.done.at(-1);
    const pause = now - this.last;
    this.last = now;
    this.undone = [];
    const latest = step?.at(-1);
    if (latest && isSameField(latest, change) && pause < TYPING_MS) {
      if (latest.op === "update" && change.op === "update") latest.after = change.after;
    } else if (step && pause < TOGETHER_MS) step.push(change);
    else this.done = [...this.done, [change]].slice(-MAX_STEPS);
  }

  /** The changes to take back, the newest first. */
  back(): Change[] {
    const step = this.done.pop();
    if (!step) return [];
    this.undone.push(step);
    // Whatever comes next is something else.
    this.last = 0;
    return step.toReversed();
  }

  /** The changes to make again, in their order. */
  again(): Change[] {
    const step = this.undone.pop();
    if (!step) return [];
    this.done.push(step);
    this.last = 0;
    return step;
  }
}

const CONFIG = "config.";

/** Each field of the config of an asset is one of its own: a change names only some of them, and others can be at the rest. */
export function apart(data: object): Values {
  const { config, ...values } = data as Values;
  if (!config || typeof config !== "object") return data as Values;
  const fields = Object.entries(config).map(([name, value]) => [CONFIG + name, value]);
  return { ...values, ...Object.fromEntries(fields) };
}

function together(values: Values): Values {
  const entries = Object.entries(values);
  const ofConfig = entries
    .filter(([name]) => name.startsWith(CONFIG))
    // Null takes out what was not there before.
    .map(([name, value]) => [name.slice(CONFIG.length), value ?? null]);
  return {
    ...Object.fromEntries(entries.filter(([name]) => !name.startsWith(CONFIG))),
    ...(ofConfig.length && { config: Object.fromEntries(ofConfig) }),
  };
}

/** Only what nobody has changed since. Undefined if there is nothing left to do. */
export function valuesToSet(data: EntityData, from: Values, to: Values): Values | undefined {
  const current = apart(data);
  const names = Object.keys(from).filter((name) =>
    isSame(current[name] ?? null, from[name] ?? null),
  );
  return names.length
    ? together(Object.fromEntries(names.map((name) => [name, to[name]])))
    : undefined;
}
