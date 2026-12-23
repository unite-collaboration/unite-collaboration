import { displayName, type Entity, type EntityDataByType, lastPosition } from "@unite/contracts";
import type { DemoServer } from "./server";
import { actors, claude, type Landmarks, mia, robin } from "./workspace";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Nothing happens behind the back of somebody who looks at another tab. */
async function pause(ms: number) {
  await wait(ms);
  while (document.hidden) await wait(500);
}

const MIA = "mia";
const CLAUDE = "claude";

/**
 * Mia and Claude at work, so that there is somebody to see. It is a script: what they change is little and
 * happens once, and after that they only look around. Nobody on this page is real, and no AI runs here.
 */
export async function startColleagues(server: DemoServer, landmarks: Landmarks) {
  const { miaAt, claudeAt, discussed } = landmarks;
  const look = (who: string, actorId: string, entityId: string, field: string | null = null) =>
    server.place(who, actorId, { entityId, field, activity: field ? "editing" : "viewing" });
  void answerRequests(server);

  look(MIA, mia.id, miaAt);
  look(CLAUDE, claude.id, claudeAt);
  await pause(4_000);
  look(CLAUDE, claude.id, claudeAt, "status");
  await pause(2_500);
  const { data } = server.get<"task">(claudeAt) ?? {};
  // Whoever visits may have moved it, and then it is theirs.
  if (data?.status === "next") update(server, claude.id, claudeAt, { status: "done" });
  look(CLAUDE, claude.id, claudeAt);

  for (;;) {
    look(MIA, mia.id, miaAt, "title");
    await pause(7_000);
    look(MIA, mia.id, discussed);
    await pause(9_000);
    look(MIA, mia.id, miaAt);
    await pause(6_000);
  }
}

function update(
  server: DemoServer,
  actorId: string,
  entityId: string,
  data: Partial<EntityDataByType["task"]>,
) {
  server.change(actorId, { id: crypto.randomUUID(), op: "update", type: "task", entityId, data });
}

/** Answers what Robin asks Claude for, the way it looks in the app. */
async function answerRequests(server: DemoServer) {
  for (;;) {
    await wait(400);
    for (const entity of server.requests) {
      const targetId = "targetId" in entity.data ? (entity.data.targetId ?? "") : entity.id;
      const request = { agentId: claude.id, problem: null, sessionUrl: null };
      server.note(entity.id, { ...request, state: "called" });
      await pause(1_200);
      server.note(entity.id, { ...request, state: "working" });
      server.place(CLAUDE, claude.id, { entityId: targetId, field: null, activity: "viewing" });
      await pause(2_200);
      answer(server, entity, targetId);
      server.note(entity.id, { ...request, state: "done" });
    }
  }
}

function answer(server: DemoServer, asked: Entity, targetId: string) {
  const create = (type: "task" | "comment", data: object) =>
    server.change(claude.id, {
      id: crypto.randomUUID(),
      op: "create",
      type,
      entityId: crypto.randomUUID(),
      data,
    } as Parameters<DemoServer["change"]>[1]);
  const name = displayName(claude, actors);
  const note = `(This answer is prepared: no AI runs on this website. In your unite, ${name} reads the record, does the work and answers here.)`;
  if (asked.type !== "comment") {
    create("comment", { targetId, body: `I have looked at it and left my notes here. ${note}` });
    return;
  }
  const { parentId } = asked.data as EntityDataByType["comment"];
  const about = server.get<"task">(targetId);
  const title = about?.type === "task" ? `Follow up: ${about.data.title}` : "Follow up";
  create("task", {
    title,
    status: "inbox",
    assigneeId: robin.id,
    aboutId: about?.type === "task" ? null : targetId,
    projectId: about?.data.projectId ?? null,
    position: lastPosition(about?.data.position ? [about.data.position] : []),
  });
  create("comment", {
    targetId,
    parentId: parentId ?? asked.id,
    body: `Done. I put “${title}” into your inbox, you can see it on the board. ${note}`,
  });
}
