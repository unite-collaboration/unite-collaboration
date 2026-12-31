import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  type Actor,
  type AssetConfig,
  type AssetProblem,
  type Entity,
  type EntityDataByType,
  MAX_CONFIG_LENGTH,
  type Mutation,
} from "@unite/contracts";
import type { Context } from "@unite/kit";
import { eq } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { assetPdf } from "../database/schema.js";
import { titleOf } from "../invoices/texts.js";
import { toXml } from "../invoices/xml.js";
import { fingerprintOf, latestOf } from "../sync/assets.js";
import { EntitiesService } from "../sync/entities.service.js";
import { dayOf } from "../sync/invoices.js";
import { SyncService } from "../sync/sync.service.js";
import { wrongOn } from "./content.js";
import { ContextService } from "./context.service.js";
import { DrawingService, RefusedError } from "./drawing.service.js";
import type { Look } from "./look.js";
import { PrintedService } from "./printed.service.js";
import { ReleasesService } from "./releases.service.js";

type Asset = EntityDataByType["asset"];
type Language = "de" | "en";

/** There is something to put right first, and where. */
export class UnfitError extends RefusedError {
  constructor(readonly problems: AssetProblem[]) {
    super(problems.map(sayProblem).join("\n"));
  }
}
export const sayProblem = ({ path, message }: AssetProblem) =>
  path.length ? `${path.join(".")}: ${message}` : message;

export interface DrawnAsset {
  name: string;
  /** Left out if the config does not fit the template at all. */
  content?: Buffer | undefined;
  problems: AssetProblem[];
  words: string;
}

/** Draws assets, and works out what a new one starts with. */
@Injectable()
export class AssetsService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly entities: EntitiesService,
    private readonly sync: SyncService,
    private readonly releases: ReleasesService,
    private readonly drawing: DrawingService,
    private readonly contexts: ContextService,
    private readonly printed: PrintedService,
  ) {}

  async find(reader: Actor, id: string) {
    const found = await this.entities.get(reader, id);
    return found?.type === "asset" ? (found as Entity<"asset">) : undefined;
  }

  /** The way it is now. What is final is always the same file. */
  async draw(reader: Actor, id: string): Promise<DrawnAsset | undefined> {
    const found = await this.find(reader, id);
    if (!found) return undefined;
    const { data } = found;
    const name = fileName(data.title);
    if (data.status === "final") {
      const [kept] = await this.db.select().from(assetPdf).where(eq(assetPdf.assetId, id));
      if (kept) return { name, content: kept.content, problems: [], words: "" };
    }
    const language = languageOf(data.config);
    const { manifest } = await this.releases.template(data.templateRelease);
    // Another copy of an invoice says the same as the one the customer has got.
    const printed =
      manifest.prints === "invoice" && data.aboutId
        ? await this.printed.invoice(reader, data.aboutId)
        : undefined;
    if (!printed || !data.aboutId) {
      const context = await this.contexts.of(reader, data.aboutId, language);
      return { name, ...(await this.drawWith(data, context, data.title)) };
    }
    const context = await this.contexts.ofInvoice(reader, data.aboutId, printed, language);
    const asPrinted = { ...printed, invoice: { ...printed.invoice, language: context.language } };
    const { number, issuedOn } = printed.invoice;
    const drawn = await this.drawWith(data, context, titleOf(asPrinted), {
      ...(number && issuedOn && { date: issuedOn, xml: toXml(printed) }),
    });
    if (!drawn.content) return { name, ...drawn };
    return { name, ...drawn, problems: [...drawn.problems, ...wrongOn(asPrinted, drawn.words)] };
  }

  /** Draws with fixed releases. Whatever is wrong with the code or the config is a problem, and not an error. */
  async drawWith(
    look: Look,
    context: Context,
    title: string,
    { date = dayOf(new Date()), xml }: { date?: string; xml?: string | undefined } = {},
  ): Promise<Omit<DrawnAsset, "name">> {
    const { templateRelease, designRelease, config } = look;
    const [template, design, images] = await Promise.all([
      this.releases.template(templateRelease),
      this.releases.design(designRelease),
      this.contexts.pictures(config, context),
    ]);
    try {
      const { pdf, problems, words } = await this.drawing.draw(
        `${templateRelease} ${designRelease}`,
        { template, design, config, context, images, title, date, xml },
      );
      return { ...(pdf && { content: Buffer.from(pdf) }), problems, words };
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error;
      const problem = { path: [], message: error.message, code: "template_failed" };
      return { problems: [problem], words: "" };
    }
  }

  /** What a new asset has in it, worked out from the record it is about. No AI has any part in it. */
  async start(reader: Actor, templateId: string, aboutId: string | null): Promise<AssetConfig> {
    const latest = await this.db.transaction((tx) => latestOf(tx, templateId));
    if (!latest) throw new RefusedError("The template does not exist");
    const [template, design, context] = await Promise.all([
      this.releases.template(latest.templateRelease),
      this.releases.design(latest.designRelease),
      this.contexts.of(reader, aboutId),
    ]);
    const { records, needsRecord } = template.manifest;
    if (!aboutId && needsRecord)
      throw new RefusedError(`This template needs aboutId: one of type ${records.join(", ")}`);
    if (aboutId && !context.record) throw new RefusedError("What it is about does not exist");
    if (context.record && !records.includes(context.record.type))
      throw new RefusedError(`This template is not for ${context.record.type}`);
    const today = dayOf(new Date());
    const { config } = await this.drawing.start(
      `${latest.templateRelease} ${latest.designRelease}`,
      {
        template,
        design,
        context: { ...context, today },
      },
    );
    // It comes out of the code of the template.
    if (!config || typeof config !== "object" || JSON.stringify(config).length > MAX_CONFIG_LENGTH)
      throw new RefusedError("The template does not start with a config that can be used");
    return config as AssetConfig;
  }

  /** Keeps the PDF as it is now, for good. Only if everything on it fits. */
  async finalize(actor: Actor, id: string): Promise<void> {
    const found = await this.find(actor, id);
    if (!found) throw new RefusedError("There is no asset with this id");
    if (found.data.status === "final") return;
    const drawn = await this.draw(actor, id);
    if (!drawn?.content || drawn.problems.length) throw new UnfitError(drawn?.problems ?? []);
    const kept = { fingerprint: fingerprintOf(found.data), content: drawn.content };
    await this.db
      .insert(assetPdf)
      .values({ assetId: id, ...kept })
      .onConflictDoUpdate({ target: assetPdf.assetId, set: kept });
    await this.save(actor, id, { status: "final" });
  }

  /** Takes over the latest template and design. What the new one does not know any more goes. */
  async refresh(actor: Actor, id: string): Promise<boolean> {
    const found = await this.find(actor, id);
    if (!found) throw new RefusedError("There is no asset with this id");
    const { templateId, templateRelease, designRelease, config } = found.data;
    const latest = templateId && (await this.db.transaction((tx) => latestOf(tx, templateId)));
    if (!latest) throw new RefusedError("Its template does not exist any more");
    if (latest.templateRelease === templateRelease && latest.designRelease === designRelease)
      return false;
    const { manifest } = await this.releases.template(latest.templateRelease);
    const known = Object.keys((manifest.schema.properties as object | undefined) ?? {});
    const gone = Object.keys(config).filter((name) => !known.includes(name));
    const change = { ...latest, config: Object.fromEntries(gone.map((name) => [name, null])) };
    await this.save(actor, id, change);
    return true;
  }

  private async save(actor: Actor, id: string, data: Partial<Asset>) {
    const change = {
      id: randomUUID(),
      op: "update",
      type: "asset",
      entityId: id,
      data,
    } as Mutation;
    const [result] = await this.sync.push(actor.id, [change]);
    if (result?.status !== "applied") throw new RefusedError(result?.reason ?? "Nothing was saved");
  }
}

/** Every template has this field, see `defineTemplate`. */
export const languageOf = (config: AssetConfig | null | undefined): Language | undefined =>
  config?.language === "de" || config?.language === "en" ? config.language : undefined;

/** Without what some system does not allow in a name. */
export const fileName = (title: string) =>
  `${
    [
      ...title
        .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ]
      .slice(0, 120)
      .join("") || "Asset"
  }.pdf`;
