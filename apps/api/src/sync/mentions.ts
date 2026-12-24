import { randomUUID } from "node:crypto";
import { hasBody, MEMBER, mentionConfig, subjects } from "@unite/contracts";
import { and, eq, inArray, isNull } from "drizzle-orm";
import * as Y from "yjs";
import type { Transaction } from "../database/database.js";
import { entity, reference } from "../database/schema.js";
import { mentionsInDoc, removesText } from "../documents/body.js";
import { notifyMentioned } from "../notifications/notify.js";
import { currentBody } from "./bodies.js";
import { eraseTree, trashedWholeOf, trashWith } from "./deletion.js";
import type { EntityRow } from "./entity-tables.js";
import { insertEntity } from "./insert.js";

/*
 * Who and what a text names. For every record in it, there is a `reference` with the kind `mentioned`, which
 * comes and goes with the mention. Whoever connects two records on purpose makes another one.
 */

interface Mentioned {
  before: Set<string>;
  after: Set<string>;
}

const mentionedBy = (id: string) => and(eq(reference.fromId, id), eq(reference.kind, "mentioned"));

/** What an update that has not been saved yet does to the mentions, or undefined if it leaves them alone. */
export async function mentionsIn(
  tx: Transaction,
  { id, type }: EntityRow,
  update: Buffer,
): Promise<Mentioned | undefined> {
  if (!hasBody(type)) return undefined;
  // Most of what people write names nobody, so this saves going through the text with every word.
  if (!update.includes(mentionConfig.type)) {
    if (!removesText(update)) return undefined;
    const [known] = await tx.select().from(reference).where(mentionedBy(id)).limit(1);
    if (!known) return undefined;
  }
  const doc = await currentBody(tx, id);
  const before = mentionsInDoc(doc);
  Y.applyUpdate(doc, update);
  return { before, after: mentionsInDoc(doc) };
}

/** Makes the references agree with the text, and tells people who were not in it before. */
export async function followMentions(
  tx: Transaction,
  actorId: string,
  id: string,
  { before, after }: Mentioned,
  isNews: boolean,
) {
  const idsOf = (mentions: Iterable<string>, isMember: boolean) =>
    [...mentions].flatMap((mention) => {
      const [kind, target = ""] = mention.split("/");
      return (kind === MEMBER) === isMember && UUID.test(target) ? [target] : [];
    });
  const wanted = new Set(idsOf(after, false));
  wanted.delete(id);
  const known = await tx
    .select({ entity, toId: reference.toId })
    .from(reference)
    .innerJoin(entity, eq(entity.id, reference.id))
    .where(mentionedBy(id));
  for (const each of known) if (!wanted.has(each.toId)) await eraseTree(tx, each.entity);
  const missing = [...wanted].filter((target) => !known.some(({ toId }) => toId === target));
  const targets = missing.length
    ? await tx
        .select({ id: entity.id })
        .from(entity)
        .where(
          and(
            inArray(entity.id, missing),
            inArray(entity.type, [...subjects]),
            isNull(entity.audience),
          ),
        )
    : [];
  for (const { id: toId } of targets) {
    const referenceId = randomUUID();
    const data = { fromId: id, toId, kind: "mentioned" as const, at: null };
    await insertEntity(tx, actorId, "reference", referenceId, data);
    const whole = await trashedWholeOf(tx, { id: referenceId, type: "reference" });
    if (whole) await trashWith(tx, referenceId, whole);
  }
  if (!isNews) return;
  const people = idsOf(after, true).filter((person) => !before.has(`${MEMBER}/${person}`));
  await notifyMentioned(tx, actorId, id, people);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
