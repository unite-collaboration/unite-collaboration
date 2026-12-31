import { isDeepStrictEqual } from "node:util";
import {
  buyerOf,
  comparePositions,
  contentOfInvoice,
  type EntityDataByType,
  FIRST_VERSION,
  type Mutation,
  SETTINGS_ID,
  settingsDefaults,
} from "@unite/contracts";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Transaction } from "../database/database.js";
import { asset, entity, lineItem, proposalVersion } from "../database/schema.js";
import { type Block, toBlocks } from "../documents/body-editor.js";
import { lookOf } from "./assets.js";
import { currentBody } from "./bodies.js";
import { type EntityRow, readData } from "./entity-tables.js";
import { dayOf } from "./invoices.js";
import type { PrintedProposal } from "./printed-proposal.js";

/*
 * Versions of a proposal. What was sent is kept the way the customer got it. The first change after that makes the proposal
 * `revised` and counts up, from 1.0 to 1.1, and it stays that until it is sent again. People can call a version whatever
 * they like at any time: what they choose is never counted on.
 */

type Proposal = EntityDataByType["proposal"];

/** Where people read German. Nobody says which language a proposal is in. */
const GERMAN = ["AT", "DE", "CH", "LI"];

/** Everything that is on it, the way it is right now. */
export async function contentOfProposal(
  tx: Transaction,
  id: string,
  data: Proposal,
): Promise<PrintedProposal> {
  const read = async <T extends "company" | "contact" | "settings">(
    type: T,
    from: string | null,
  ) => (from ? ((await readData(tx, type, [from])).get(from) as EntityDataByType[T]) : undefined);
  const rows = await tx
    .select({ id: lineItem.id })
    .from(lineItem)
    .innerJoin(entity, eq(entity.id, lineItem.id))
    .where(and(eq(lineItem.proposalId, id), isNull(entity.deletedAt)));
  const found = await readData(
    tx,
    "line_item",
    rows.map((row) => row.id),
  );
  const items = [...found]
    .map(([id, data]) => ({ id, data: data as EntityDataByType["line_item"] }))
    .sort(comparePositions)
    .map(({ data }) => data);
  const settings = (await read("settings", SETTINGS_ID)) ?? settingsDefaults;
  const buyer = buyerOf(
    await read("company", data.companyId),
    await read("contact", data.contactId),
  );
  const { seller, ...content } = contentOfInvoice({
    invoice: {
      taxCase: "standard",
      discount: data.discount,
      servedFrom: null,
      servedUntil: null,
      kind: "invoice",
    },
    items,
    settings,
    buyer,
  });
  const look = await lookOf(tx, "proposal", id);
  return {
    proposal: data,
    items,
    text: toBlocks(await currentBody(tx, id)),
    seller,
    buyer: content.buyer,
    currency: content.currency,
    language: !buyer || GERMAN.includes(buyer.country) ? "de" : "en",
    // What has not been sent yet is of today, not of the version before.
    day: (data.status !== "revised" && data.sentOn) || dayOf(new Date()),
    isSmallBusiness: settings.smallBusiness && items.every(({ taxRate }) => !taxRate),
    brand: { logoId: settings.logoId, color: settings.color },
    ...(look && { look }),
  };
}

/** What makes it another offer. A new address of the customer does not, nor an empty line at the end of the text. */
function essenceOf({ proposal, items, text, look }: PrintedProposal) {
  const { title, discount, validUntil, companyId, contactId } = proposal;
  const essence = {
    // Such as what is included. Another design says the same.
    config: look?.config ?? null,
    ...{ title, discount, validUntil, companyId, contactId },
    items: items.map(({ position: _, ...item }) => item),
    text: text.map(withoutId).filter(({ content, children, type }) => {
      return type !== "paragraph" || children.length || !Array.isArray(content) || content.length;
    }),
  };
  // One of the two comes out of the database, where nothing is `undefined`.
  return JSON.parse(JSON.stringify(essence));
}

const withoutId = ({ id: _, children, ...block }: Block): Omit<Block, "id"> => ({
  ...block,
  children: children.map(withoutId) as Block[],
});

export interface ProposalBefore {
  id: string;
  data: Proposal | undefined;
  /** Whether it said the same as what was sent last. */
  isSame: boolean;
}

/** The proposal a change is about, the way it is before that change. Null for everything else. */
export async function proposalBehind(
  tx: Transaction,
  { type, entityId, ...change }: Mutation,
): Promise<ProposalBefore | null> {
  if (type !== "proposal" && type !== "line_item" && type !== "asset") return null;
  let id: string | null = entityId;
  if (type === "asset") {
    const [found] = await tx.select().from(asset).where(eq(asset.id, entityId));
    const given = "data" in change ? (change.data as Partial<EntityDataByType["asset"]>) : {};
    id = found?.aboutId ?? given.aboutId ?? null;
  }
  if (type === "line_item") {
    const [item] = await tx.select().from(lineItem).where(eq(lineItem.id, entityId));
    const given = "data" in change ? (change.data as Partial<EntityDataByType["line_item"]>) : {};
    id = item?.proposalId ?? given.proposalId ?? null;
  }
  if (!id) return null;
  const data = (await load(tx, id))?.data;
  // Most assets are about something else.
  if (!data && type === "asset") return null;
  if (!data) return { id, data, isSame: false };
  const content = await contentOfProposal(tx, id, data);
  const [latest] = await sentOf(tx, id);
  if (latest) return { id, data, isSame: saysTheSame(latest.content, content) };
  // It was sent before versions were kept.
  if (data.status === "sent") await keep(tx, id, 1, content);
  return { id, data, isSame: data.status === "sent" };
}

/** What a proposal should say about itself after something has changed, if that is not what it says already. */
export async function versionAfter(
  tx: Transaction,
  { id, data: before, isSame: wasSame }: ProposalBefore,
  isNews: boolean,
): Promise<{ current: EntityRow; data: Proposal; fields: string[] } | undefined> {
  const known = await load(tx, id);
  if (!known || known.current.deletedAt) return;
  const { current, data } = known;
  const sent = await sentOf(tx, id);
  const [latest] = sent;
  const content = await contentOfProposal(tx, id, data);
  const isSame = latest !== undefined && saysTheSame(latest.content, content);
  const isNow = data.status !== before?.status;
  const result = { ...data, version: data.version || before?.version || FIRST_VERSION };

  if (latest) {
    const last = latest.content.proposal.version;
    const following = versionFollowing(
      last,
      sent.map((each) => each.content.proposal.version),
    );
    // What is corrected after it was accepted is no new offer.
    if (wasSame && !isSame && result.version === last && data.status !== "accepted") {
      result.version = following;
    }
    if (!wasSame && isSame && result.version === following) result.version = last;
    const isLast = isSame && result.version === last;
    if (data.status === "sent" && !isNow && !isLast) result.status = "revised";
    const wasLast = wasSame && before?.version === last;
    if (data.status === "revised" && !isNow && isLast && !wasLast) result.status = "sent";
  } else if (data.status === "revised") result.status = "draft";

  const isNew = !isSame || result.version !== latest?.content.proposal.version;
  if (isNow && isNew && (data.status === "sent" || data.status === "accepted")) {
    const today = dayOf(new Date());
    // The day of the version before says nothing about this one.
    const isOutdated = !data.sentOn || data.sentOn === latest?.content.day;
    if (data.status === "sent" && isNews && isOutdated) result.sentOn = today;
    const day = data.status === "accepted" && latest ? today : (result.sentOn ?? today);
    await keep(tx, id, (latest?.sequence ?? 0) + 1, { ...content, proposal: result, day });
  }
  const fields = (["version", "status", "sentOn"] as const).filter(
    (field) => result[field] !== data[field],
  );
  return fields.length ? { current, data: result, fields } : undefined;
}

/** 1.1 after 1.0, 2.1 after 2, and nothing that was sent already. */
function versionFollowing(version: string, taken: string[]): string {
  const next = /^\d+$/.test(version)
    ? `${version}.1`
    : /\d/.test(version)
      ? version.replace(/\d+(?=\D*$)/, (number) => String(BigInt(number) + 1n))
      : `${version} 2`;
  // There is no room to count any further.
  if (next.length > 20) return version;
  return taken.includes(next) ? versionFollowing(next, taken) : next;
}

const saysTheSame = (one: PrintedProposal, other: PrintedProposal) =>
  isDeepStrictEqual(essenceOf(one), essenceOf(other));

async function load(tx: Transaction, id: string) {
  const [current] = await tx.select().from(entity).where(eq(entity.id, id));
  const data = (await readData(tx, "proposal", [id])).get(id) as Proposal | undefined;
  return current && data && { current, data };
}

/** What was sent so far, the latest first. */
const sentOf = (tx: Transaction, id: string) =>
  tx
    .select()
    .from(proposalVersion)
    .where(eq(proposalVersion.proposalId, id))
    .orderBy(desc(proposalVersion.sequence));

const keep = (tx: Transaction, proposalId: string, sequence: number, content: PrintedProposal) =>
  tx.insert(proposalVersion).values({ proposalId, sequence, content });
