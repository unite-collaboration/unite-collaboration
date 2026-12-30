import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  type AgentConnection,
  type AutomationType,
  type EntityDataByType,
  type EntityType,
  MAX_CHAIN,
  SETTINGS_ID,
} from "@unite/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ActorsService } from "../src/actors/actors.service.js";
import { AutomationsService } from "../src/automations/automations.service.js";
import { hundred, type Wanted, type When } from "./hundred.js";
import { Device, eventually, type Member, startWorkspace } from "./workspace.js";

/*
 * All of them at once, with two people at work and somebody in the place of Claude who does what each one says. What has to
 * happen is worked out here in the plainest way, and compared with what did: nothing may be missing, and nothing extra.
 */

type Who = Wanted["who"];
interface Person {
  member: Member;
  device: Device;
  claude: Client;
}

/** Those that would go wrong first: set off by whatever Claude makes or finishes. Nobody has asked for them. */
const traps: Wanted[] = [
  {
    title: "Every new task",
    who: "anna",
    when: { on: "on_create", type: "task", afterClaude: true },
    makes: ["task"],
  },
  {
    title: "Every new document",
    who: "ben",
    when: { on: "on_create", type: "document", afterClaude: true },
    makes: ["expense"],
  },
  {
    title: "Every finished task",
    who: "ben",
    when: { on: "on_status", type: "task", to: "done", afterClaude: true },
  },
];
const all = [...hundred, ...traps];

let workspace: Awaited<ReturnType<typeof startWorkspace>>;
let provider: Server;
const people = {} as Record<Who, Person>;
const whos = ["anna", "ben"] as const;
const byTitle = new Map(all.map((each) => [each.title, each]));
const idOf = new Map<string, string>();
const titleOf = new Map<string, string>();
const HASH = "c".repeat(64);
let projectId: string;
let companyId: string;

async function connect(url: string, member: Member) {
  const response = await fetch(`${workspace.url}/api/agent`, {
    method: "PUT",
    headers: { authorization: `Bearer ${member.token}`, "content-type": "application/json" },
    body: JSON.stringify({ webhookUrl: `${url}/routines/1/fire`, webhookToken: "secret" }),
  });
  const { agentId } = (await response.json()) as AgentConnection;
  const token = await workspace.app.get(ActorsService).renewToken(agentId);
  const claude = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${workspace.url}/api/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await claude.connect(transport as Parameters<typeof claude.connect>[0]);
  return claude;
}

async function use<T>(who: Who, name: string, args: Record<string, unknown> = {}) {
  const result = await people[who].claude.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  if (result.isError) throw new Error(`${name}: ${content?.text}`);
  return JSON.parse(content?.text ?? "null") as T;
}

const query = (text: string, values: unknown[] = []) => workspace.sql.query(text, values);
const startDue = (now?: Date) => workspace.app.get(AutomationsService).startDue(now);
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);

/** When it is this time there, in summer and in winter. */
const inVienna = (date: string, time: string) => {
  const clock = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", timeStyle: "short" });
  const [winter, summer] = ["+01:00", "+02:00"].map((zone) =>
    Date.parse(`${date}T${time}:00${zone}`),
  );
  return (clock.format(winter) === time ? winter : summer) as number;
};

/** Everything a device wrote has arrived, and nothing was refused. */
async function sent(...some: Who[]) {
  for (const who of some.length ? some : whos) {
    const { client } = people[who].device;
    await eventually(() => expect(client.pendingCount).toBe(0), 60_000);
    expect(client.rejected.map(({ reason }) => reason)).toEqual([]);
  }
}

// What Claude does

interface Request {
  requestId: string;
  type: string;
  automationId: string;
  about?: { id: string; type: string };
  task?: { text: string };
}
interface Started {
  who: Who;
  title: string;
}

const titled = (type: AutomationType, title: string) => {
  if (type === "feedback") return { statement: title };
  const isNamed = ["company", "contact", "file", "project", "opportunity"].includes(type);
  return isNamed ? { name: title } : { title };
};
const given = (type: AutomationType, title: string) => ({
  ...titled(type, title),
  ...((type === "expense" || type === "income") && { amount: 1_200, dueOn: "2026-12-31" }),
});

/** One run from beginning to end. Whoever is to be asked is asked, and says yes. */
async function work(who: Who, { requestId, automationId, task }: Request) {
  const automation = byTitle.get(titleOf.get(automationId) as string) as Wanted;
  if (automation.asks && !task) {
    const { taskId } = await use<{ taskId: string }>(who, "answer_request", {
      requestId,
      answer: "This is what I would do",
      task: { title: `May I: ${automation.title}`, markdown: "- [x] The first\n- [x] The second" },
    });
    const { client } = people[who].device;
    await eventually(() => expect(client.get(taskId)).toBeDefined(), 60_000);
    await client.update("task", taskId, { status: "done" });
    await sent(who);
    return false;
  }
  for (const type of automation.makes ?? []) {
    await use(who, `create_${type}`, given(type, `By Claude: ${automation.title}`));
  }
  await use(who, "answer_request", { requestId, answer: "Done" });
  return true;
}

/** Until there is nothing more to do. Something that goes round in circles would never get there. */
async function workOff(first?: Date): Promise<Started[]> {
  const started: Started[] = [];
  // Otherwise a busy test would be over the limit of a day.
  await query("update automation_start set at = at - interval '2 days'");
  if (first) await startDue(first);
  for (let round = 0; ; round++) {
    expect(round, `Does not come to an end: ${started.map(({ title }) => title)}`).toBeLessThan(80);
    await startDue(inMinutes(2));
    let isIdle = true;
    for (const who of whos) {
      const requests = await use<Request[]>(who, "get_requests");
      expect(requests.length).toBeLessThanOrEqual(1);
      for (const request of requests) {
        isIdle = false;
        if (await work(who, request)) {
          started.push({ who, title: titleOf.get(request.automationId) as string });
        }
      }
    }
    const { rows } = await query("select from automation_cue");
    if (isIdle && !rows.length) break;
  }
  return started;
}

// What has to happen

interface Event {
  who: Who;
  type: AutomationType;
  isNew?: boolean;
  status?: string;
  causes?: string[];
}

const isSetOff = ({ when }: Wanted, { type, isNew, status, causes }: Event) =>
  (when.on === "on_create" || when.on === "on_status") &&
  when.type === type &&
  (when.on === "on_create" ? Boolean(isNew) : when.to === status) &&
  (!causes || Boolean(when.afterClaude));

/** All that follows from one automation, step by step. */
function runOf({ who, title, makes = [] }: Wanted, before: string[] = []): Started[] {
  const causes = [title, ...before];
  return [
    { who, title },
    ...makes.flatMap((type) => following({ who, type, isNew: true, causes })),
  ];
}

function following(event: Event): Started[] {
  const causes = event.causes ?? [];
  if (causes.length >= MAX_CHAIN) return [];
  return all
    .filter((each) => each.who === event.who && isSetOff(each, event))
    .filter(({ title }) => !causes.includes(title))
    .flatMap((each) => runOf(each, causes));
}

const inWords = (started: Started[]) => started.map(({ who, title }) => `${who}: ${title}`).sort();
const seen = new Set<string>();
async function expectAfter(what: string, expected: Started[], first?: Date) {
  const started = await workOff(first);
  for (const { title } of started) seen.add(title);
  expect(inWords(started), what).toEqual(inWords(expected));
}

const fieldsOf = (when: When) => ({
  occasion: when.on,
  startsItself: when.on !== "click",
  ...("type" in when && { recordType: when.type }),
  ...("to" in when && { reaches: when.to }),
  ...("afterClaude" in when && { afterClaude: true }),
  ...("meeting" in when && { meetingType: when.meeting }),
  ...(when.on === "schedule" && {
    time: when.time,
    ...(when.days === "month end" ? { monthDay: 31 } : { weekdays: [...when.days] }),
  }),
});

beforeAll(async () => {
  provider = createServer((request, response) => {
    request.resume();
    request.on("end", () => response.end("{}"));
  });
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
  process.env.AGENT_WEBHOOK_ORIGINS = url;
  workspace = await startWorkspace();
  for (const [who, name] of [
    ["anna", "Anna"],
    ["ben", "Ben"],
  ] as const) {
    const member = await workspace.addMember("human", name);
    const device = await Device.start(workspace.url, member);
    people[who] = { member, device, claude: await connect(url, member) };
  }
  await query("insert into blob (hash, size, state) values ($1, 1, 'done')", [HASH]);
  // What was there before sets nothing off.
  const { client } = people.anna.device;
  projectId = await client.create("project", { name: "Known" });
  companyId = await client.create("company", {
    name: "Customer Ltd",
    address: "Hauptplatz 2, 8010 Graz",
    vatId: "ATU87654321",
  });
  await client.update("settings", SETTINGS_ID, {
    companyName: "Example Ltd",
    companyAddress: "Ringstraße 1, 1010 Wien",
    vatId: "ATU12345678",
    iban: "AT61 1904 3002 3457 3201",
  });
  for (const each of all) {
    const id = await people[each.who].device.client.create("automation", {
      title: each.title,
      asksFirst: Boolean(each.asks),
      ...fieldsOf(each.when),
    } as unknown as { title: string });
    idOf.set(each.title, id);
    titleOf.set(id, each.title);
  }
  await sent();
  await eventually(() => {
    for (const who of whos) {
      expect(people[who].device.client.list("automation")).toHaveLength(all.length);
    }
  }, 60_000);
}, 600_000);

afterAll(async () => {
  for (const who of whos) {
    await people[who]?.claude.close();
    people[who]?.device.crash();
  }
  await workspace.stop();
  provider.close();
  delete process.env.AGENT_WEBHOOK_ORIGINS;
});

const LONG = 1_800_000;

it("keeps all of them as they were written", () => {
  expect(hundred).toHaveLength(100);
  expect(new Set(all.map(({ title }) => title)).size).toBe(all.length);
  for (const { title, when } of all) {
    const data = people.ben.device.client.get(idOf.get(title) as string)?.data;
    expect(data, title).toMatchObject(fieldsOf(when));
  }
});

describe.each(whos)("what %s does", (who) => {
  const mine = () => people[who].device.client;
  const made = new Map<AutomationType, string>();
  async function make(type: AutomationType, more: object = {}, status?: string) {
    const data = { ...given(type, `New ${type}`), ...more };
    const id = await mine().create(type as EntityType, data as never);
    await sent(who);
    await expectAfter(
      `${who} makes: ${type}`,
      following({ who, type, isNew: true, ...(status && { status }) }),
    );
    return id;
  }
  async function move(type: AutomationType, id: string, field: string, status: string) {
    await mine().update(type as EntityType, id, { [field]: status } as never);
    await sent(who);
    await expectAfter(`${who} moves: ${type} to ${status}`, following({ who, type, status }));
  }
  const invoice = async () => {
    const id = await make("invoice", { companyId, servedFrom: "2026-05-01" });
    await mine().create("line_item", { invoiceId: id, title: "D", quantity: 1, unitPrice: 100 });
    await sent(who);
    return id;
  };

  it(
    "sets off what is for something new",
    async () => {
      const assigneeId = people[who].member.actor.id;
      const file = { targetId: null, hash: HASH, size: 1, mimeType: "text/plain" };
      made.set("contact", await make("contact"));
      made.set("company", await make("company"));
      made.set("task", await make("task", { status: "next", assigneeId }));
      made.set("document", await make("document"));
      made.set("file", await make("file", file));
      made.set("proposal", await make("proposal"));
      made.set("expense", await make("expense"));
      made.set("income", await make("income"));
      made.set("invoice", await invoice());
      made.set("feedback", await make("feedback"));
      made.set("idea", await make("idea"));
      made.set("goal", await make("goal"));
      made.set("project", await make("project"));
      made.set("opportunity", await make("opportunity"));
      // A file that belongs to something is where it should be, and five bills in a row are five bills.
      await mine().create("file", { ...file, name: "At its place", targetId: projectId });
      await sent(who);
      await expectAfter("A file with a place", []);
      for (let count = 0; count < 5; count++) {
        await mine().create("file", { ...file, name: `Bill ${count}` });
      }
      await sent(who);
      const one = following({ who, type: "file", isNew: true });
      await expectAfter("Five files", Array.from({ length: 5 }, () => one).flat());
    },
    LONG,
  );

  it(
    "sets off what is for a status",
    async () => {
      const of = (type: AutomationType) => made.get(type) as string;
      await move("task", of("task"), "status", "waiting");
      await move("task", of("task"), "status", "done");
      await move("proposal", of("proposal"), "status", "sent");
      await move("proposal", of("proposal"), "status", "accepted");
      await move("proposal", await make("proposal"), "status", "declined");
      await move("opportunity", of("opportunity"), "stage", "proposal");
      await move("opportunity", of("opportunity"), "stage", "won");
      const lost = await make("opportunity");
      await mine().update("opportunity", lost, { stage: "lost", lostReason: "Too late" });
      await sent(who);
      await expectAfter("Lost", following({ who, type: "opportunity", status: "lost" }));
      await move("invoice", of("invoice"), "status", "issued");
      await move("invoice", of("invoice"), "status", "paid");
      const wrong = await invoice();
      await move("invoice", wrong, "status", "issued");
      await move("invoice", wrong, "status", "cancelled");
      await move("project", of("project"), "status", "active");
      await move("project", of("project"), "status", "done");
      await move("company", of("company"), "kind", "customer");
      await move("goal", of("goal"), "status", "reached");
      await mine().create("reference", { fromId: projectId, toId: of("idea") });
      await move("idea", of("idea"), "status", "accepted");
    },
    LONG,
  );

  it(
    "starts with a click, also what somebody else has written, and only with the own Claude",
    async () => {
      const clicked = all.filter(({ when }) => when.on === "click");
      made.set("meeting", await make("meeting"));
      for (const { title, when, makes, asks } of clicked) {
        if (when.on !== "click") continue;
        const aboutId = made.get(when.type) as string;
        await mine().create("run", { automationId: idOf.get(title) as string, aboutId });
        await sent(who);
        const own = { title, who, when, ...(makes && { makes }), ...(asks && { asks }) };
        await expectAfter(`${who} clicks: ${title}`, runOf(own));
      }
    },
    LONG,
  );
});

it(
  "takes care of each kind of meeting before and after it, with the Claude of one person",
  async () => {
    const forMeeting = (who: Who, on: string, type: string) =>
      all
        .filter(({ when }) => when.on === on)
        .filter(
          (each) => each.who === who && (!("meeting" in each.when) || each.when.meeting === type),
        )
        .flatMap((each) => runOf(each));
    for (const type of ["daily", "retro", "internal", "external"] as const) {
      for (const who of whos) {
        const other = who === "anna" ? "ben" : "anna";
        const { client } = people[who].device;
        const meet = async (from: number, to: number) => {
          const meetingId = await client.create("meeting", {
            title: `${type} of ${who}`,
            type,
            startsAt: inMinutes(from).toISOString(),
            endsAt: inMinutes(to).toISOString(),
          } as EntityDataByType["meeting"]);
          await client.create("attendee", { meetingId, actorId: people[other].member.actor.id });
          await sent(who);
          return meetingId;
        };
        await meet(45, 90);
        await expectAfter(`Before ${type} of ${who}`, forMeeting(who, "before_meeting", type));
        const meetingId = await meet(-90, -30);
        const { id } = await use<{ id: string }>(who, "create_transcript", { meetingId });
        const utterances = [{ at: 1, speaker: "Anna", text: "We agree" }];
        await use(who, "append_transcript", { meetingId, utterances });
        await expectAfter("Somebody may still be talking", []);
        await query(
          "update entity set updated_at = now() - interval '15 minutes', created_at = now() - interval '20 minutes' where id = $1",
          [id],
        );
        // As the clock stands still for them, only what is new since then counts.
        await query(
          `update automation_state set active_since = now() - interval '1 day'
           where automation_id in (select id from automation where occasion = 'after_meeting')`,
        );
        await expectAfter(`After ${type} of ${who}`, forMeeting(who, "after_meeting", type));
        await expectAfter("Only once", []);
      }
    }
  },
  LONG,
);

it(
  "goes by the clock on each day of a week and at the end of a month",
  async () => {
    const scheduled = all.filter(({ when }) => when.on === "schedule");
    const times = [
      ...new Set(scheduled.flatMap(({ when }) => (when.on === "schedule" ? [when.time] : []))),
    ].sort();
    // Days to come: what was due this morning, the server would make up for by itself.
    const now = new Date();
    const lastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0));
    for (let count = 0; count < 8; count++) {
      const day = new Date(lastDay.getTime() + (count - 7) * 86_400_000);
      const date = day.toISOString().slice(0, 10);
      for (const time of times) {
        const expected = scheduled.filter(
          ({ when }) =>
            when.on === "schedule" &&
            when.time === time &&
            (when.days === "month end" ? count === 7 : when.days.includes(day.getUTCDay() || 7)),
        );
        await expectAfter(
          `${date} ${time}`,
          expected.flatMap((each) => runOf(each)),
          new Date(inVienna(date, time) + 20_000),
        );
      }
    }
  },
  LONG,
);

it("has used every one of them, and nobody has a run that is stuck", async () => {
  expect(all.map(({ title }) => title).filter((title) => !seen.has(title))).toEqual([]);
  const { rows } = await query(
    "select state, needs_you, count(*)::int from agent_request group by 1, 2",
  );
  expect(rows).toMatchObject([{ state: "done", needs_you: false }]);
  for (const who of whos) {
    const failed = people[who].device.client
      .list("notification")
      .filter(({ data }) => data.reason === "failed");
    expect(failed).toEqual([]);
  }
});
