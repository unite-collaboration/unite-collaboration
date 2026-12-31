import { isAsset, mergeConfig } from "./assets.js";
import { withClosing } from "./closing.js";
import type { EntityData, EntityType } from "./entities.js";

/**
 * What an entity says after a change. The server and the devices both use this, so that what somebody
 * sees without a connection is what they get.
 */
export function combine<T extends EntityData>(
  type: EntityType,
  before: T,
  change: object,
  now: string,
): T {
  const data = withClosing(type, { ...before, ...change }, now);
  if (isAsset(data) && isAsset(before) && data.config !== before.config)
    return { ...data, config: mergeConfig(before.config, data.config) };
  // Another device may have been further already.
  if (
    "readAt" in before &&
    "readAt" in data &&
    before.readAt &&
    (data.readAt ?? "") < before.readAt
  )
    return { ...data, readAt: before.readAt };
  return withFieldsOfMain(data);
}

/**
 * A subtask is in the project of its main task and comes again together with it, so it has nothing of its own
 * that could say something else.
 */
export const withFieldsOfMain = <T extends EntityData>(data: T): T =>
  "assigneeId" in data && data.parentId && (data.projectId || data.rhythm)
    ? { ...data, projectId: null, rhythm: null }
    : data;

/** Says how far somebody has got. The history would be full of nothing else. */
export const isQuiet = (type: EntityType, fields: readonly string[]) =>
  (type === "participant" || type === "notification") &&
  fields.every((field) => field === "readAt");

/** Fields that only ever move on, so going back to an old version leaves them alone. */
const KEPT: readonly string[] = [
  "readAt",
  "nextProposalNumber",
  "nextInvoiceNumber",
  "number",
  "version",
];
export const keepProgress = <T extends EntityData>(restored: T, current: T): T => ({
  ...restored,
  ...Object.fromEntries(Object.entries(current).filter(([field]) => KEPT.includes(field))),
});

/** Whether something in an inbox is new to its person. More news about the same makes it new again. */
export const isNewsUnread = ({
  updatedAt,
  data: { readAt },
}: {
  updatedAt: string;
  data: { readAt: string | null };
}) => readAt === null || updatedAt > readAt;

/** Whether somebody has not seen a message yet. */
export const isUnread = (
  message: { createdAt: string; createdBy: string },
  { actorId, readAt }: { actorId: string; readAt: string | null },
) => message.createdBy !== actorId && (readAt === null || message.createdAt > readAt);
