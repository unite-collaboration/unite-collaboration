import { createHash } from "node:crypto";
import type {
  AssetSubject,
  EntityData,
  EntityDataByType,
  EntityType,
  TemplateManifest,
} from "@unite/contracts";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Look } from "../assets/look.js";
import type { Transaction } from "../database/database.js";
import {
  asset,
  assetPdf,
  designSystem,
  entity,
  invoice,
  release,
  settings,
  template,
} from "../database/schema.js";
import { Rejection } from "./rejection.js";

/*
 * What has to be true of design systems, templates and assets. What they are drawn with is a release, which never changes: an
 * asset keeps its own until somebody takes over the latest one. Nothing is drawn in here: whatever takes long happens before.
 */

type Asset = EntityDataByType["asset"];
type Template = EntityDataByType["template"];
type DesignSystem = EntityDataByType["design_system"];

/** Fills in what follows from the release, and refuses what does not go together. */
export async function settleAsset<T extends EntityData>(
  tx: Transaction,
  type: EntityType,
  id: string,
  data: T,
  before?: EntityData,
  /** An older version is brought back: what was final then may be open now. */
  isRestored = false,
): Promise<T> {
  if (type === "design_system") {
    await findRelease(tx, "design_system", (data as DesignSystem).release);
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
  const manifest = await manifestOf(tx, releases.templateRelease);
  if (manifest.prints) await checkNotIssued(tx, data.aboutId);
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
  if (data.status === "final" && !isSame && isRestored) data = { ...data, status: "draft" };
  if (before.status === "final" && data.status === "final" && !isSame)
    throw new Rejection("It is final. Set its status to draft before you change it");
  const manifest = await manifestOf(tx, templateRelease);
  if (designRelease !== before.designRelease) await findRelease(tx, "design_system", designRelease);
  if (aboutId !== before.aboutId) await checkSubject(tx, aboutId, templateRelease);
  if (manifest.prints && !isSame && !isRestored) {
    await checkNotIssued(tx, before.aboutId);
    await checkNotIssued(tx, aboutId);
  }
  if (data.status === "final" && before.status !== "final") {
    if (manifest.prints)
      throw new Rejection(
        `It is final as soon as the ${manifest.prints} is ${manifest.prints === "invoice" ? "issued" : "sent"}`,
      );
    const [kept] = await tx
      .select({ fingerprint: assetPdf.fingerprint })
      .from(assetPdf)
      .where(eq(assetPdf.assetId, id));
    if (kept?.fingerprint !== fingerprintOf(data)) {
      if (isRestored) return { ...data, status: "draft" };
      throw new Rejection("Finish it first, so that its PDF is made: see finish_asset");
    }
  }
  return data;
}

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

/** An issued invoice looks the way the customer got it. */
async function checkNotIssued(tx: Transaction, aboutId: string | null) {
  if (!aboutId) return;
  const [found] = await tx
    .select({ status: invoice.status })
    .from(invoice)
    .where(eq(invoice.id, aboutId));
  if (found && found.status !== "draft")
    throw new Rejection("The invoice is issued, so it stays the way it looks");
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
 * What an invoice or a proposal is drawn with: what somebody has set up for just this one, or else what the settings say.
 * Undefined for the template that unite comes with.
 */
export async function lookOf(
  tx: Transaction,
  type: "invoice" | "proposal",
  id: string,
): Promise<Look | undefined> {
  const [own] = await tx
    .select({
      templateRelease: asset.templateRelease,
      designRelease: asset.designRelease,
      config: asset.config,
    })
    .from(asset)
    .innerJoin(entity, eq(entity.id, asset.id))
    .innerJoin(release, eq(release.hash, asset.templateRelease))
    .where(
      and(
        eq(asset.aboutId, id),
        isNull(entity.deletedAt),
        sql`${release.manifest}->>'prints' = ${type}`,
      ),
    )
    .orderBy(desc(entity.createdAt), desc(entity.id))
    .limit(1);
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
