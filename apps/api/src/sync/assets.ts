import { createHash } from "node:crypto";
import type {
  AssetSubject,
  EntityData,
  EntityDataByType,
  EntityType,
  TemplateManifest,
} from "@unite/contracts";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import type { Look } from "../assets/look.js";
import type { Transaction } from "../database/database.js";
import {
  asset,
  assetPdf,
  designSystem,
  entity,
  invoice,
  proposal,
  release,
  settings,
  template,
} from "../database/schema.js";
import { dayOf } from "./invoices.js";
import { Rejection } from "./rejection.js";

/*
 * What has to be true of design systems, templates and assets. What they are drawn with is a release, which never changes: an
 * asset keeps its own until somebody takes over the latest one. Nothing is drawn in here: whatever takes long happens before.
 */

type Asset = EntityDataByType["asset"];
type Template = EntityDataByType["template"];
type Printed = EntityDataByType["invoice" | "proposal"];
type DesignSystem = EntityDataByType["design_system"];

/** Fills in what follows from the release, and refuses what does not go together. */
export async function settleAsset<T extends EntityData>(
  tx: Transaction,
  type: EntityType,
  id: string,
  data: T,
  before?: EntityData,
  /** An older version is brought back: what was final then may be a draft now. */
  isRestored = false,
): Promise<T> {
  if (type === "design_system") {
    await findRelease(tx, "design_system", (data as DesignSystem).release);
    return data;
  }
  if (type === "invoice" || type === "proposal") {
    const { layoutId } = data as Printed;
    const isNew = layoutId !== (before as Printed | undefined)?.layoutId;
    if (layoutId && isNew && !isRestored) await checkLayout(tx, type, id, layoutId);
    return data;
  }
  if (type === "template") return settleTemplate(tx, data as Template) as Promise<T>;
  if (type !== "asset") return data;
  const result = before
    ? await settleChange(tx, id, data as Asset, before as Asset, isRestored)
    : await settleNew(tx, data as Asset);
  return result as T;
}

async function findRelease(tx: Transaction, kind: "design_system" | "template", hash: string) {
  const [found] = await tx
    .select({ manifest: release.manifest, designHash: release.designHash })
    .from(release)
    .where(and(eq(release.hash, hash), eq(release.kind, kind)));
  if (!found) throw new Rejection("There is no such release. Publish its files first");
  return found;
}
const manifestOf = async (tx: Transaction, hash: string) =>
  (await findRelease(tx, "template", hash)).manifest as TemplateManifest;

async function settleTemplate(tx: Transaction, data: Template): Promise<Template> {
  const { records, prints = null } = await manifestOf(tx, data.release);
  return { ...data, recordTypes: records as AssetSubject[], prints };
}

async function settleNew(tx: Transaction, data: Asset): Promise<Asset> {
  if (!data.templateId) throw new Rejection("The template does not exist any more");
  const releases = await latestOf(tx, data.templateId);
  if (!releases) throw new Rejection("The template does not exist");
  await checkSubject(tx, data.aboutId, releases.templateRelease);
  return { ...data, ...releases, status: "draft" };
}

async function settleChange(
  tx: Transaction,
  id: string,
  data: Asset,
  before: Asset,
  isRestored: boolean,
): Promise<Asset> {
  const isSame = fingerprintOf(data) === fingerprintOf(before);
  const { templateRelease, designRelease, aboutId } = data;
  if (data.status === "final" && !isSame && isRestored) data = asDraft(data);
  if (before.status === "final" && data.status === "final" && !isSame)
    throw new Rejection("It is final, so it stays the way it is. Make another one instead");
  const manifest = await manifestOf(tx, templateRelease);
  if (designRelease !== before.designRelease) await findRelease(tx, "design_system", designRelease);
  if (aboutId !== before.aboutId) await checkSubject(tx, aboutId, templateRelease);
  if (manifest.prints && !isSame && !isRestored) await checkNotIssued(tx, id);
  if (data.status === "final" && before.status !== "final") {
    if (await isLayout(tx, id))
      throw new Rejection("It is the PDF of a record, and is kept when that is sent");
    if (manifest.prints === "invoice" && (await isDraft(tx, aboutId)))
      throw new Rejection("Issue the invoice first, so that it has a number");
    const [kept] = await tx
      .select({ fingerprint: assetPdf.fingerprint })
      .from(assetPdf)
      .where(eq(assetPdf.assetId, id));
    if (kept?.fingerprint !== fingerprintOf(data)) {
      if (isRestored) return asDraft(data);
      throw new Rejection("Its PDF has to be kept first: see finalize_asset");
    }
  }
  if (data.status === "draft") return asDraft(data);
  return { ...data, finalOn: data.finalOn ?? before.finalOn ?? dayOf(new Date()) };
}
const asDraft = (data: Asset): Asset => ({ ...data, status: "draft", finalOn: null });

/** What its PDF is made of. The same again gives the same name, whatever the order of the fields. */
export const fingerprintOf = ({ title, aboutId, config, templateRelease, designRelease }: Asset) =>
  createHash("sha256")
    .update(JSON.stringify([title, aboutId, inOrder(config), templateRelease, designRelease]))
    .digest("hex");
const inOrder = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(inOrder);
  if (!value || typeof value !== "object") return value;
  return Object.entries(value)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, each]) => [name, inOrder(each)]);
};

async function checkSubject(tx: Transaction, aboutId: string | null, templateRelease: string) {
  const { records, needsRecord } = await manifestOf(tx, templateRelease);
  if (!aboutId) {
    if (needsRecord)
      throw new Rejection(`This template needs aboutId: one of type ${records.join(", ")}`);
    return;
  }
  const [about] = await tx.select({ type: entity.type }).from(entity).where(eq(entity.id, aboutId));
  if (about && !(records as string[]).includes(about.type))
    throw new Rejection(
      records.length
        ? `This template is for ${records.join(", ")}, not for ${about.type}`
        : "This template is about no record: leave out aboutId",
    );
}

/** The PDF of an issued invoice stays the way the customer got it. Others about it can be anything. */
async function checkNotIssued(tx: Transaction, id: string) {
  const [found] = await tx
    .select({ status: invoice.status })
    .from(invoice)
    .where(and(eq(invoice.layoutId, id), ne(invoice.status, "draft")));
  if (found) throw new Rejection("It is the PDF of an issued invoice, so it stays the way it is");
}

/** Whether an invoice or a proposal has it as its PDF. */
async function isLayout(tx: Transaction, id: string) {
  const [[ofInvoice], [ofProposal]] = await Promise.all([
    tx.select({ id: invoice.id }).from(invoice).where(eq(invoice.layoutId, id)).limit(1),
    tx.select({ id: proposal.id }).from(proposal).where(eq(proposal.layoutId, id)).limit(1),
  ]);
  return Boolean(ofInvoice ?? ofProposal);
}

async function isDraft(tx: Transaction, invoiceId: string | null) {
  if (!invoiceId) return false;
  const [found] = await tx
    .select({ status: invoice.status })
    .from(invoice)
    .where(eq(invoice.id, invoiceId));
  return found?.status === "draft";
}

/** Only an asset that is about the invoice or the proposal, and draws it, can be its PDF. */
async function checkLayout(
  tx: Transaction,
  type: "invoice" | "proposal",
  id: string,
  layoutId: string,
) {
  const [found] = await tx
    .select({
      aboutId: asset.aboutId,
      status: asset.status,
      prints: sql`${release.manifest}->>'prints'`,
    })
    .from(asset)
    .innerJoin(release, eq(release.hash, asset.templateRelease))
    .where(eq(asset.id, layoutId));
  if (found && (found.aboutId !== id || found.prints !== type))
    throw new Rejection(`layoutId has to be an asset about this ${type} whose template prints it`);
  if (found?.status === "final")
    throw new Rejection("This asset is final, so it cannot follow the record any more");
}

/** The releases something new is made with. */
export async function latestOf(tx: Transaction, templateId: string) {
  const [found] = await tx
    .select({
      templateRelease: template.release,
      design: designSystem.release,
      checkedWith: release.designHash,
    })
    .from(template)
    .innerJoin(release, eq(release.hash, template.release))
    .leftJoin(designSystem, eq(designSystem.id, template.designSystemId))
    .where(eq(template.id, templateId));
  if (!found) return undefined;
  // Without its design system, it still has the one it was made with.
  const designRelease = found.design ?? found.checkedWith;
  if (!designRelease) throw new Error(`Release ${found.templateRelease} has no design system`);
  return { templateRelease: found.templateRelease, designRelease };
}

/**
 * What an invoice or a proposal is drawn with: the asset somebody has chosen for just this one, or else what the settings say.
 * Undefined for the template that unite comes with.
 */
export async function lookOf(
  tx: Transaction,
  type: "invoice" | "proposal",
  id: string,
): Promise<Look | undefined> {
  const printed = type === "invoice" ? invoice : proposal;
  const [own] = await tx
    .select({
      templateRelease: asset.templateRelease,
      designRelease: asset.designRelease,
      config: asset.config,
    })
    .from(printed)
    .innerJoin(asset, eq(asset.id, printed.layoutId))
    .innerJoin(entity, eq(entity.id, asset.id))
    .innerJoin(release, eq(release.hash, asset.templateRelease))
    .where(
      and(
        eq(printed.id, id),
        // It can be about something else by now.
        eq(asset.aboutId, id),
        isNull(entity.deletedAt),
        sql`${release.manifest}->>'prints' = ${type}`,
      ),
    );
  if (own) return own;
  const [chosen] = await tx
    .select({ id: template.id, prints: template.prints })
    .from(settings)
    .innerJoin(
      template,
      eq(
        template.id,
        type === "invoice" ? settings.invoiceTemplateId : settings.proposalTemplateId,
      ),
    )
    .innerJoin(entity, eq(entity.id, template.id))
    .where(isNull(entity.deletedAt));
  if (chosen?.prints !== type) return undefined;
  const latest = await latestOf(tx, chosen.id);
  return latest && { ...latest, config: null };
}

/** The settings can only name a template that prints what they need it for. */
export async function checkTemplates(tx: Transaction, data: EntityDataByType["settings"]) {
  for (const [id, prints] of [
    [data.invoiceTemplateId, "invoice"],
    [data.proposalTemplateId, "proposal"],
  ] as const) {
    if (!id) continue;
    const [found] = await tx
      .select({ prints: template.prints })
      .from(template)
      .where(eq(template.id, id));
    if (found && found.prints !== prints)
      throw new Rejection(`${prints}TemplateId has to be a template that prints the ${prints}`);
  }
}
