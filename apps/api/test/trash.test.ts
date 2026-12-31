import { randomUUID } from "node:crypto";
import {
  allRelations,
  type EntityType,
  type Mutation,
  type MutationResult,
  SETTINGS_ID,
} from "@unite/contracts";
import { afterAll, beforeAll, expect, it } from "vitest";
import { SyncService } from "../src/sync/sync.service.js";
import { publishForAll } from "./template-files.js";
import { Device, haveSettled, type Member, startWorkspace } from "./workspace.js";

/*
 * Two things, one of which points to the other, and everything that can happen to them in every order.
 * A small model says what should come out. It is compared with the server, with the device that does the
 * last step without a connection, and with a device that only watches.
 */

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let anna: Member;
let a: Device;
let b: Device;

beforeAll(async () => {
  workspace = await startWorkspace();
  anna = await workspace.addMember("human", "Anna");
  a = await Device.start(workspace.url, anna);
  b = await Device.start(workspace.url, anna);
  const { designSystem, template, templateId } = await publishForAll(workspace, anna.actor);
  minimal.design_system = designSystem;
  minimal.template = template;
  minimal.asset = { title: "Asset", templateId };
});

afterAll(async () => {
  a.crash();
  b.crash();
  await workspace.stop();
});

/** "with": went into the trash because of the other one. */
interface State {
  whole: "here" | "trash" | "gone";
  item: "here" | "trash" | "with" | "gone";
  linked: boolean;
}
type Kind = "part" | "member" | "link";

const steps = ["delete whole", "delete item", "restore whole", "restore item"].concat(
  "erase whole",
  "erase item",
  "move item away",
  "move item back",
);

/** What should happen. Undefined if it should be refused. */
function after(state: State, step: string, kind: Kind): State | undefined {
  const { whole, item, linked } = state;
  switch (step) {
    case "delete whole":
      if (whole !== "here") return state;
      return {
        ...state,
        whole: "trash",
        item: item === "here" && linked && kind !== "link" ? "with" : item,
      };
    case "delete item":
      return item === "here" ? { ...state, item: "trash" } : state;
    case "restore whole":
      if (whole === "gone") return undefined;
      return { ...state, whole: "here", item: item === "with" ? "here" : item };
    case "restore item":
      // Goes back to the first version, which points to the other one if there still is one.
      if (item === "gone") return undefined;
      return {
        whole: kind === "part" && whole === "trash" ? "here" : whole,
        item: "here",
        linked: whole !== "gone",
      };
    case "erase whole":
      if (whole === "here") return undefined;
      if (whole === "gone") return state;
      if (kind === "part") return { whole: "gone", item: "gone", linked: false };
      return { whole: "gone", item: item === "with" ? "gone" : item, linked: false };
    case "erase item":
      if (item === "here") return undefined;
      return { ...state, item: "gone", linked: false };
    case "move item away":
      return item === "here" ? { ...state, linked: false } : undefined;
    default:
      return item === "here" ? { ...state, linked: whole !== "gone" } : undefined;
  }
}

/** Every state there is, with the shortest way to it. */
function waysTo(kind: Kind, known: readonly string[]) {
  const start: State = { whole: "here", item: "here", linked: true };
  const ways = new Map([[JSON.stringify(start), { state: start, way: [] as string[] }]]);
  for (const { state, way } of ways.values()) {
    for (const step of known) {
      const next = after(state, step, kind);
      const name = JSON.stringify(next);
      if (next && !ways.has(name)) ways.set(name, { state: next, way: [...way, step] });
    }
  }
  return [...ways.values()];
}

const minimal: { [T in EntityType]?: object } = {
  company: { name: "Company" },
  contact: { name: "Contact" },
  opportunity: { name: "Opportunity" },
  project: { name: "Project" },
  task: { title: "Task" },
  document: { title: "Document" },
  meeting: { title: "Meeting" },
  proposal: { title: "Proposal" },
  income: { title: "Grant", amount: 1, dueOn: "2026-01-01" },
  expense: { title: "Rent", amount: 1, dueOn: "2026-01-01" },
  invoice: { title: "Invoice" },
  line_item: { title: "Item" },
  file: { name: "File", size: 1, mimeType: "text/plain" },
  comment: { body: "Comment" },
  goal: { title: "Goal" },
  idea: { title: "Idea" },
  feedback: { statement: "Feedback" },
  automation: { title: "Automation" },
  category: { title: "Category", kind: "income" },
  transcript: {},
  // The rest of them is there once somebody has published something, see `beforeAll`.
  design_system: {},
  template: {},
  asset: { title: "Asset" },
};

/** Belong to two others at once. */
const needsBoth: EntityType[] = ["attendee", "reference", "opportunity_contact"];

// What is said in private has rules of its own, see `conversations.test.ts`. A thread needs a target too.
const pairs = allRelations
  .flatMap(({ to, ...relation }) => to.map((wholeType) => ({ ...relation, wholeType })))
  .filter(
    ({ type, wholeType }) => minimal[wholeType] && (minimal[type] || needsBoth.includes(type)),
  )
  .filter(({ type, field }) => type !== "comment" || field === "targetId")
  // Only the server makes an invoice that cancels another one.
  .filter(({ field }) => field !== "cancelsId" && field !== "previousId")
  // An asset has to be about its proposal already, see `proposals.test.ts`.
  .filter(({ field }) => field !== "layoutId")
  // Expenses have categories of their own.
  .filter(({ type, field }) => type !== "expense" || field !== "categoryId");

/**
 * They all follow one of three rules, so some of each are enough every day. `entities.test.ts` has a short
 * test for all. Before changing the rules or how they are applied, try everything with ALL_RELATIONS=1.
 */
const usual = [
  "contact.companyId",
  "task.projectId",
  "task.parentId",
  "document.parentId",
  "attendee.contactId",
  "reference.toId",
].concat("expense.recurringId", "file.targetId", "comment.targetId");
const chosen = process.env.ALL_RELATIONS
  ? pairs
  : pairs.filter(
      ({ type, field }, index) =>
        usual.includes(`${type}.${field}`) &&
        pairs.findIndex((pair) => pair.type === type && pair.field === field) === index,
    );
const groups = [...new Set(chosen.map(({ type }) => type))].map(
  (type) => [type, chosen.filter((pair) => pair.type === type)] as const,
);

it.each(groups)(
  "%s: whatever is deleted, restored, erased and moved, in any order",
  async (_, relations) => {
    const sync = workspace.app.get(SyncService);
    const pushed: Mutation[] = [];
    const send = async (mutations: Mutation[]) => {
      const results: MutationResult[] = [];
      while (mutations.length) {
        results.push(...(await sync.push(anna.actor.id, mutations.splice(0, 200))));
      }
      return results;
    };

    const scenarios = relations.flatMap(({ type, field, kind, wholeType }) => {
      // Parts stay where they are, and so does everything whose link cannot be changed.
      const canMove = kind !== "part" && field !== "templateId";
      const possible = steps.filter((step) => canMove || !step.startsWith("move"));
      return waysTo(kind, possible).flatMap(({ state, way }) =>
        possible.map((last) => {
          const [whole, item] = [randomUUID(), randomUUID()];
          const hash = Buffer.from(`${item}${randomUUID()}`).toString("hex").slice(0, 64);
          const others: Record<string, object> = {
            file: { hash },
            attendee: field === "meetingId" ? { name: "Somebody" } : {},
            [field === "recurringId" ? type : ""]: { recurringOn: "2026-02-01" },
            invoice: field === "finalId" ? { kind: "advance" } : {},
          };
          const wholeData = { ...minimal[wholeType], ...(wholeType === "file" && { hash }) };
          const itemData = { ...minimal[type], ...others[type], [field]: whole };
          const toMutation = (step: string): Mutation => {
            const [name, what] = step.split(" ");
            const target =
              what === "whole" ? { type: wholeType, entityId: whole } : { type, entityId: item };
            const id = randomUUID();
            if (name === "restore") return { id, op: "restore", ...target, version: 1 };
            if (name !== "move") return { id, op: name, ...target } as Mutation;
            const data = { [field]: step.endsWith("away") ? null : whole };
            return { id, op: "update", ...target, data } as Mutation;
          };
          const create = (type: EntityType, entityId: string, data: object) =>
            ({ id: randomUUID(), op: "create", type, entityId, data }) as Mutation;
          return {
            name: `${type}.${field} > ${wholeType}: ${[...way, last].join(", ")}`,
            ...{ whole, item, type, wholeType, field, kind, hash, state, last, toMutation },
            before: [
              create(wholeType, whole, wholeData),
              create(type, item, itemData),
              ...way.map(toMutation),
            ],
            expected: after(state, last, kind),
          };
        }),
      );
    });
    type Scenario = (typeof scenarios)[number];

    // Some belong to two others, so they also need another side.
    const [meeting, opportunity, contact] = [randomUUID(), randomUUID(), randomUUID()];
    pushed.push({
      id: randomUUID(),
      op: "create",
      type: "meeting",
      entityId: meeting,
      data: { title: "Meeting" },
    });
    for (const [type, entityId] of [
      ["opportunity", opportunity],
      ["contact", contact],
    ] as const) {
      pushed.push({ id: randomUUID(), op: "create", type, entityId, data: { name: "Other side" } });
    }
    for (const { before, type, field } of scenarios) {
      const made = before[1] as { data: Record<string, unknown> };
      if (type === "attendee" && field === "contactId") made.data.meetingId = meeting;
      if (type === "reference") made.data[field === "toId" ? "fromId" : "toId"] = meeting;
      if (type === "opportunity_contact") {
        if (field === "contactId") made.data.opportunityId = opportunity;
        else made.data.contactId = contact;
      }
      pushed.push(...before);
    }
    const refused = (await send(pushed)).filter(({ status }) => status === "rejected");
    expect(refused).toEqual([]);
    const files = scenarios.filter(({ type }) => type === "file");
    for (const { hash, state } of files) {
      if (state.item === "gone") continue;
      await workspace.sql.query("insert into blob (hash, size, state) values ($1, 1, 'done')", [
        hash,
      ]);
    }
    await haveSettled(workspace, [a, b]);

    // All of them at the end, because together they say more than the first one.
    const problems: string[] = [];
    const compare = (is: unknown, should: unknown, what: string) => {
      if (is !== should) problems.push(`${what}: ${is} instead of ${should}`);
    };
    const check = ({ client }: Device, scenario: Scenario, state: State, when: string) => {
      const { whole, item, field, name } = scenario;
      const text = `${name} (${when})`;
      const found = client.get(item);
      const isDeleted = state.item === "trash" || state.item === "with";
      compare(client.get(whole) !== undefined, state.whole === "here", `other shown, ${text}`);
      compare(found !== undefined, state.item === "here", `shown, ${text}`);
      compare(client.isDeleted(whole), state.whole === "trash", `other in trash, ${text}`);
      // What goes with it for good is out of sight at once, and off the device after the next sync.
      if (when !== "offline" || state.whole !== "gone") {
        compare(client.isDeleted(item), isDeleted, `in trash, ${text}`);
      }
      // The server empties links to what is gone. Until then, they lead nowhere.
      if (found && !(when === "offline" && state.whole === "gone")) {
        const value = (found.data as unknown as Record<string, unknown>)[field];
        compare(value, state.linked ? whole : null, `link, ${text}`);
      }
      // Whatever went along is not listed: it comes back with the other one.
      const isListed = client.trash.some(({ id }) => id === item);
      if (state.item === "with") compare(isListed, false, `listed, ${text}`);
    };
    for (const scenario of scenarios) check(b, scenario, scenario.state, "before");

    // The last step without a connection. What the device shows then has to be what comes out.
    a.goOffline();
    for (const { toMutation, last } of scenarios) {
      const change = toMutation(last);
      const { client } = a;
      if (change.op === "delete") await client.delete(change.type, change.entityId);
      else if (change.op === "erase") await client.erase(change.type, change.entityId);
      else if (change.op === "restore") await client.restore(change.type, change.entityId, 1);
      else if (change.op === "update")
        await client.update(change.type, change.entityId, change.data as never);
    }
    for (const scenario of scenarios) {
      // It cannot know the older version, or that somebody will say no.
      const { expected, state, last, kind } = scenario;
      if (!expected) continue;
      // The server brings back what a part needs, see `SyncClient.restore`.
      if (last === "restore item" && kind === "part" && state.whole === "trash") continue;
      if (last === "restore item" && expected.linked !== state.linked) continue;
      check(a, scenario, expected, "offline");
    }
    a.goOnline();
    await expect.poll(() => a.client.pendingCount, { timeout: 30_000, interval: 50 }).toBe(0);

    const wrong = new Set(a.client.rejected.map(({ mutation }) => mutation.entityId));
    for (const { whole, item, last, expected, name } of scenarios) {
      compare(wrong.has(last.endsWith("whole") ? whole : item), !expected, `refused, ${name}`);
    }
    for (const { mutation } of [...a.client.rejected]) {
      await a.client.dismissRejected(mutation.id);
    }
    await haveSettled(workspace, [a, b]);
    for (const scenario of scenarios) {
      for (const device of [a, b]) {
        check(device, scenario, scenario.expected ?? scenario.state, "afterwards");
      }
    }

    // Nothing is left of what is gone, and content is only given up with its file.
    const { rows } = await workspace.sql.query("select id from entity");
    const known = new Set(rows.map(({ id }) => id));
    const contents = await workspace.sql.query("select hash from blob where state = 'done'");
    const kept = new Set(contents.rows.map(({ hash }) => hash));
    for (const { whole, item, type, hash, expected, state, name } of scenarios) {
      const end = expected ?? state;
      compare(known.has(whole), end.whole !== "gone", `stored, ${name}`);
      compare(known.has(item), end.item !== "gone", `stored, ${name}`);
      if (type === "file") compare(kept.has(hash), end.item !== "gone", `content, ${name}`);
    }
    expect(known.has(SETTINGS_ID)).toBe(true);
    expect(problems).toEqual([]);
  },
  600_000,
);
