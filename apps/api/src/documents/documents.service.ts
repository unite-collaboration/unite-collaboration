import { createHash, randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  BODY_FIELD,
  type Dates,
  type Focus,
  type Mutation,
  type TypeWithBody,
} from "@unite/contracts";
import { z } from "zod";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { PresenceService } from "../live/presence.service.js";
import { currentBody } from "../sync/bodies.js";
import { SyncService } from "../sync/sync.service.js";
import {
  type Block,
  cursorAtEnd,
  fromMarkdown,
  replaceBlocks,
  toBlocks,
  toMarkdown,
} from "./body-editor.js";

/** Agents write one block at a time, so that people can follow. Long texts speed up. */
const STEP_MS = 200;
const LONGEST_WAIT_MS = 4_000;

const blockId = z.string().describe("Id of a block, from get");
const revision = z
  .string()
  .describe("Revision of that block, from get. Proves that you know what it says now.");
const markdown = z.string().min(1).max(200_000);

export const bodyChangeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("append"), markdown }),
  z.strictObject({ action: z.literal("insert_after"), blockId, markdown }),
  z.strictObject({ action: z.literal("replace"), blockId, revision, markdown }),
  z.strictObject({ action: z.literal("delete"), blockId, revision }),
]);
type BodyChange = z.infer<typeof bodyChangeSchema>;

/** One visible step: puts `block` after another one, in its place, or takes one away. */
type Step =
  | { place: "end"; block: Block }
  | { place: "after" | "at"; target: string; block: Block }
  | { place: "remove"; target: string };

/** The agent has to look at the document again before it can make this change. */
export class OutdatedError extends Error {}

/** Lets agents read and write text the way people see it: as blocks. */
@Injectable()
export class DocumentsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
    private readonly presence: PresenceService,
  ) {}

  /** The top-level blocks. Nested ones are part of the Markdown of the block they are in. */
  async read(documentId: string) {
    return Promise.all(toBlocks(await this.load(documentId)).map(describe));
  }

  /** Makes all changes, or none if the agent's idea of the document is outdated. */
  async change(actor: Actor, type: TypeWithBody, documentId: string, changes: BodyChange[]) {
    // All steps build on the document as it is now. Whatever people write in the meantime merges
    // with them, whereas reading again before each step would mean overwriting it.
    const doc = await this.load(documentId);
    await checkRevisions(toBlocks(doc), changes);
    const steps: Step[] = [];
    for (const change of changes) steps.push(...(await toSteps(change)));
    const edits = steps.map((step) => {
      const blocks = toBlocks(doc);
      const update = replaceBlocks(doc, applyStep(blocks, step));
      const shown = step.place === "remove" ? neighbour(blocks, step.target) : step.block.id;
      return { update, cursor: shown ? cursorAtEnd(doc, shown) : undefined };
    });

    const wait = Math.min(STEP_MS, LONGEST_WAIT_MS / edits.length);
    for (const [index, { update, cursor }] of edits.entries()) {
      if (index) await pause(wait);
      await this.write(actor, type, documentId, update);
      const focus: Focus = { entityId: documentId, field: BODY_FIELD, activity: "editing" };
      this.presence.touchAgent(actor, cursor ? { ...focus, cursor } : focus);
    }
  }

  /** Writes the text of something that was just created. Nobody is there yet to follow, so all at once. */
  async fill(
    actor: Actor,
    type: TypeWithBody,
    documentId: string,
    markdown: string,
    { createdAt, updatedAt = createdAt }: Dates = {},
  ) {
    const blocks = await fromMarkdown(markdown);
    if (!blocks.length) return;
    const update = replaceBlocks(await this.load(documentId), blocks);
    await this.write(actor, type, documentId, update, updatedAt ? { updatedAt } : undefined);
  }

  private async write(
    actor: Actor,
    type: TypeWithBody,
    entityId: string,
    content: Uint8Array,
    dates?: Dates,
  ) {
    const update = Buffer.from(content).toString("base64");
    const edit: Mutation = { id: randomUUID(), op: "edit", type, entityId, update, dates };
    const [result] = await this.sync.push(actor.id, [edit]);
    if (result?.status === "rejected") throw new Error(result.reason);
  }

  private load(documentId: string) {
    return this.db.transaction((tx) => currentBody(tx, documentId));
  }
}

async function describe(block: Block) {
  const markdown = (await toMarkdown([block])).trim();
  const revision = createHash("sha256").update(markdown).digest("hex").slice(0, 8);
  return { id: block.id, revision, markdown };
}

async function checkRevisions(blocks: Block[], changes: BodyChange[]) {
  for (const change of changes) {
    if (change.action !== "replace" && change.action !== "delete") continue;
    const block = blocks.find(({ id }) => id === change.blockId);
    if (block && (await describe(block)).revision !== change.revision) {
      throw new OutdatedError(`Block ${change.blockId} has changed since you read it`);
    }
  }
}

async function toSteps(change: BodyChange): Promise<Step[]> {
  if (change.action === "delete") return [{ place: "remove", target: change.blockId }];
  const blocks = await fromMarkdown(change.markdown);
  if (change.action === "append") return blocks.map((block) => ({ place: "end", block }));

  const steps: Step[] = [];
  let target = change.blockId;
  for (const [index, block] of blocks.entries()) {
    if (change.action === "replace" && index === 0) {
      // Keeps its id, so that only the words that differ change and comments or cursors stay put.
      steps.push({ place: "at", target, block: { ...block, id: target } });
    } else {
      steps.push({ place: "after", target, block });
      target = block.id;
    }
  }
  return steps;
}

function applyStep(blocks: Block[], step: Step): Block[] {
  if (step.place === "end") {
    // The empty line an editor leaves at the end is where writing continues.
    const last = blocks.at(-1);
    return [...(last && isEmpty(last) ? blocks.slice(0, -1) : blocks), step.block];
  }
  let found = false;
  const visit = (list: Block[]): Block[] =>
    list.flatMap((block) => {
      if (block.id !== step.target) return [{ ...block, children: visit(block.children) }];
      found = true;
      if (step.place === "remove") return [];
      return step.place === "at" ? [step.block] : [block, step.block];
    });
  const next = visit(blocks);
  if (!found) throw new OutdatedError(`Block ${step.target} does not exist any more`);
  return next;
}

const isEmpty = (block: Block) =>
  block.type === "paragraph" &&
  block.children.length === 0 &&
  (block.content as unknown[]).length === 0;

function neighbour(blocks: Block[], id: string) {
  const index = blocks.findIndex((block) => block.id === id);
  return (blocks[index - 1] ?? blocks[index + 1])?.id;
}
