import { createHash, randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  BODY_FIELD,
  type Dates,
  describeData,
  type Focus,
  MEMBER,
  type Mutation,
  type TextPartName,
  type TypeWithBody,
  type TypeWithDoc,
  textParts,
  textPartsOf,
  type Utterance,
} from "@unite/contracts";
import type * as Y from "yjs";
import { z } from "zod";
import { ActorsService } from "../actors/actors.service.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { PresenceService } from "../live/presence.service.js";
import { currentBody } from "../sync/bodies.js";
import { EntitiesService } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { type Block, cursorAtEnd, replaceBlocks, toBlocks, toMarkdown } from "./body-editor.js";
import { mentionsOf, withTitles } from "./markdown.js";
import { MarkdownService } from "./markdown.service.js";
import {
  appendUtterances,
  changeUtterances,
  readUtterances,
  replaceUtterances,
  type UtteranceChange,
} from "./transcript.js";

/** Agents write one block at a time, so that people can follow. Long texts speed up. */
const STEP_MS = 200;
const LONGEST_WAIT_MS = 4_000;

const blockId = z.string().describe("Id of a block, from get");
const revision = z
  .string()
  .describe("Revision of that block, from get. Proves that you know what it says now.");
const markdown = z.string().min(1).max(200_000);

export const partSchema = z
  .enum(textParts)
  .describe("Which text of a meeting. Everything else has only notes.");

export const bodyChangeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("append"), markdown, part: partSchema.optional() }),
  z.strictObject({ action: z.literal("insert_after"), blockId, markdown }),
  z.strictObject({ action: z.literal("replace"), blockId, revision, markdown }),
  z.strictObject({ action: z.literal("delete"), blockId, revision }),
]);
type BodyChange = z.infer<typeof bodyChangeSchema>;

/** One visible step: puts `block` after another one, in its place, or takes one away. */
type Step =
  | { place: "end"; part: TextPartName; block: Block }
  | { place: "after" | "at"; part: TextPartName; target: string; block: Block }
  | { place: "remove"; part: TextPartName; target: string };

export interface BlockInfo {
  id: string;
  revision: string;
  /** Only for meetings, which have several texts. */
  part?: TextPartName;
  /** 1 for the largest. Only for headings. */
  level?: number;
  markdown: string;
}

/** The agent has to look at the document again before it can make this change. */
export class OutdatedError extends Error {}

/** Lets agents read and write text the way people see it: as blocks. */
@Injectable()
export class DocumentsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly sync: SyncService,
    private readonly presence: PresenceService,
    private readonly entities: EntitiesService,
    private readonly actors: ActorsService,
    private readonly markdown: MarkdownService,
  ) {}

  /** The text as it is, for a PDF for example. */
  async blocksOf(
    type: TypeWithBody,
    id: string,
    parts: readonly TextPartName[] = textPartsOf(type),
  ): Promise<Block[]> {
    const doc = await this.load(id);
    return this.refreshTitles(parts.flatMap((part) => toBlocks(doc, part)));
  }

  /** The top-level blocks. Nested ones are part of the Markdown of the block they are in. */
  async read(type: TypeWithBody, id: string): Promise<BlockInfo[]> {
    const doc = await this.load(id);
    const parts = textPartsOf(type);
    const blocks = parts.flatMap((part) => {
      const all = toBlocks(doc, part);
      // The empty line that every text starts with is no news.
      const isUnused = parts.length > 1 && all.length === 1 && all.every(isEmpty);
      return isUnused ? [] : all.map((block) => ({ part, block }));
    });
    const shown = await this.refreshTitles(blocks.map(({ block }) => block));
    const numbers = numbersOf(blocks.map(({ block }) => block));
    return blocks.map(({ part, block }, index) => ({
      id: block.id,
      // Of what is stored: somebody renaming a record elsewhere has not changed this text.
      revision: revisionOf(block),
      ...(parts.length > 1 && { part }),
      ...(block.type === "heading" && { level: Number(block.props.level ?? 1) }),
      markdown: printOne(withNumber(shown[index] ?? block, numbers[index])),
    }));
  }

  /**
   * Makes all changes, or none if the agent's idea of the document is outdated. Answers with the blocks it
   * has written.
   */
  async change(
    actor: Actor,
    type: TypeWithBody,
    documentId: string,
    changes: BodyChange[],
    dates?: Dates,
  ) {
    // All steps build on the document as it is now. Whatever people write in the meantime merges
    // with them, whereas reading again before each step would mean overwriting it.
    const doc = await this.load(documentId);
    const parts = textPartsOf(type);
    const partOf = (id: string) => {
      const part = parts.find((each) => hasBlock(toBlocks(doc, each), id));
      if (!part) throw new OutdatedError(`Block ${id} does not exist any more`);
      return part;
    };
    checkRevisions(
      parts.flatMap((part) => toBlocks(doc, part)),
      changes,
    );
    const steps: Step[] = [];
    const homes = new Map<string, TextPartName>();
    for (const change of changes) {
      if (change.action === "append" && change.part && !parts.includes(change.part)) {
        throw new OutdatedError(`A ${type} has no ${change.part}`);
      }
      const part =
        change.action === "append"
          ? (change.part ?? "notes")
          : (homes.get(change.blockId) ?? partOf(change.blockId));
      if (change.action !== "append") homes.set(change.blockId, part);
      const blocks = change.action === "delete" ? [] : await this.parse(change.markdown);
      steps.push(...toSteps(change, blocks, part));
    }
    const edits = steps.map((step) => {
      const blocks = toBlocks(doc, step.part);
      const update = replaceBlocks(doc, applyStep(blocks, step), step.part);
      const shown = step.place === "remove" ? neighbour(blocks, step.target) : step.block.id;
      const cursor = shown ? cursorAtEnd(doc, shown, step.part) : undefined;
      return { update, cursor, field: step.part === "notes" ? BODY_FIELD : step.part };
    });

    const wait = Math.min(STEP_MS, LONGEST_WAIT_MS / edits.length);
    for (const [index, { update, cursor, field }] of edits.entries()) {
      // What is noted for an earlier day is nothing to watch.
      if (index && !dates?.updatedAt) await pause(wait);
      await this.write(actor, type, documentId, update, dates);
      const focus: Focus = { entityId: documentId, field, activity: "editing" };
      this.presence.touchAgent(actor, cursor ? { ...focus, cursor } : focus);
    }
    const written = new Set(steps.flatMap((step) => ("block" in step ? [step.block.id] : [])));
    return parts
      .flatMap((part) => toBlocks(doc, part))
      .filter(({ id }) => written.has(id))
      .map((block) => ({ id: block.id, revision: revisionOf(block) }));
  }

  /**
   * Makes a text say this, for what comes from elsewhere. Nobody is there to follow, so all at once. Blocks
   * that stay the same keep their ids, and nothing happens if all of them do.
   */
  async fill(
    actor: Actor,
    type: TypeWithBody,
    documentId: string,
    texts: Partial<Record<TextPartName, string>>,
    { createdAt, updatedAt = createdAt }: Dates = {},
  ) {
    for (const part of textPartsOf(type)) {
      const text = texts[part];
      if (text === undefined) continue;
      const doc = await this.load(documentId);
      const known = await this.refreshTitles(toBlocks(doc, part));
      const ids = new Map<string, string[]>();
      for (const block of known) {
        const said = printOne(block);
        ids.set(said, [...(ids.get(said) ?? []), block.id]);
      }
      const blocks = (await this.parse(text)).map((block) => {
        const id = ids.get(printOne(block))?.shift();
        return id ? { ...block, id } : block;
      });
      if (toMarkdown(known).trim() === toMarkdown(blocks).trim()) continue;
      const update = replaceBlocks(doc, blocks, part);
      await this.write(actor, type, documentId, update, updatedAt ? { updatedAt } : undefined);
    }
  }

  async utterances(id: string): Promise<Utterance[]> {
    return readUtterances(await this.load(id));
  }

  async say(actor: Actor, id: string, said: Omit<Utterance, "id">[], dates?: Dates) {
    const update = appendUtterances(await this.load(id), said);
    await this.write(actor, "transcript", id, update, dates);
  }

  /** Makes a transcript say this. What stays the same keeps its ids, and nothing happens if all of it does. */
  async transcribe(actor: Actor, id: string, said: Omit<Utterance, "id">[], dates?: Dates) {
    const update = replaceUtterances(await this.load(id), said);
    if (update) await this.write(actor, "transcript", id, update, dates);
  }

  /** What was there before is gone for good: see `appendUpdate`. */
  async correct(actor: Actor, id: string, changes: readonly UtteranceChange[]): Promise<boolean> {
    const update = changeUtterances(await this.load(id), changes);
    if (update) await this.write(actor, "transcript", id, update);
    return update !== undefined;
  }

  /** What is named in a text gets the title it has now, whatever whoever wrote it called it. */
  private async parse(text: string): Promise<Block[]> {
    return this.refreshTitles(await this.markdown.read(text));
  }

  /** What is private keeps the name it has here: its real one must not get into a text for everybody. */
  private async refreshTitles(blocks: Block[]): Promise<Block[]> {
    const mentions = mentionsOf(blocks);
    if (!mentions.length) return blocks;
    const titles = new Map<string, { entity: string; title: string }>();
    if (mentions.some(({ entity }) => entity === MEMBER)) {
      for (const { id, name } of await this.actors.list()) {
        titles.set(id, { entity: MEMBER, title: name });
      }
    }
    const ids = [
      ...new Set(mentions.map(({ id }) => id).filter((id) => z.uuid().safeParse(id).success)),
    ];
    for (const { id, type, data } of await this.entities.severalForAll(ids)) {
      titles.set(id, { entity: type, title: describeData(data).title });
    }
    return withTitles(blocks, titles);
  }

  private async write(
    actor: Actor,
    type: TypeWithDoc,
    entityId: string,
    content: Uint8Array,
    dates?: Dates,
  ) {
    const update = Buffer.from(content).toString("base64");
    const edit: Mutation = { id: randomUUID(), op: "edit", type, entityId, update, dates };
    const [result] = await this.sync.push(actor.id, [edit]);
    if (result?.status === "rejected") throw new Error(result.reason);
  }

  private load(documentId: string): Promise<Y.Doc> {
    return this.db.transaction((tx) => currentBody(tx, documentId));
  }
}

const printOne = (block: Block) => toMarkdown([block]).trim();

const revisionOf = (block: Block) =>
  createHash("sha256").update(printOne(block)).digest("hex").slice(0, 8);

function checkRevisions(blocks: Block[], changes: BodyChange[]) {
  for (const change of changes) {
    if (change.action !== "replace" && change.action !== "delete") continue;
    const block = blocks.find(({ id }) => id === change.blockId);
    if (block && revisionOf(block) !== change.revision) {
      throw new OutdatedError(`Block ${change.blockId} has changed since you read it`);
    }
  }
}

const isNumbered = (block?: Block) => block?.type === "numberedListItem";

/** Which number each item of a list has. Alone, each would be the first. */
function numbersOf(blocks: readonly Block[]) {
  let last = 0;
  return blocks.map((block) => {
    if (!isNumbered(block)) {
      last = 0;
      return undefined;
    }
    last = last ? last + 1 : Number(block.props.start ?? 1);
    return last;
  });
}

const withNumber = (block: Block, start?: number): Block =>
  start === undefined ? block : { ...block, props: { ...block.props, start } };

/** What follows another item goes on counting by itself, whatever number somebody wrote. */
function withoutNumber(block: Block, before?: Block): Block {
  if (!isNumbered(block) || !isNumbered(before)) return block;
  const { start: _, ...props } = block.props;
  return { ...block, props };
}

const hasBlock = (blocks: Block[], id: string): boolean =>
  blocks.some((block) => block.id === id || hasBlock(block.children, id));

function toSteps(change: BodyChange, blocks: Block[], part: TextPartName): Step[] {
  if (change.action === "delete") return [{ place: "remove", part, target: change.blockId }];
  if (change.action === "append") return blocks.map((block) => ({ place: "end", part, block }));

  const steps: Step[] = [];
  let target = change.blockId;
  for (const [index, block] of blocks.entries()) {
    if (change.action === "replace" && index === 0) {
      // Keeps its id, so that only the words that differ change and comments or cursors stay put.
      steps.push({ place: "at", part, target, block: { ...block, id: target } });
    } else {
      steps.push({ place: "after", part, target, block });
      target = block.id;
    }
  }
  return steps;
}

function applyStep(blocks: Block[], step: Step): Block[] {
  if (step.place === "end") {
    // The empty line an editor leaves at the end is where writing continues.
    const last = blocks.at(-1);
    const rest = last && isEmpty(last) ? blocks.slice(0, -1) : blocks;
    return [...rest, withoutNumber(step.block, rest.at(-1))];
  }
  let found = false;
  const visit = (list: Block[]): Block[] =>
    list.flatMap((block, index) => {
      if (block.id !== step.target) return [{ ...block, children: visit(block.children) }];
      found = true;
      if (step.place === "remove") return [];
      return step.place === "at"
        ? [withoutNumber(step.block, list[index - 1])]
        : [block, withoutNumber(step.block, block)];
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
