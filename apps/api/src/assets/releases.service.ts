import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { Injectable } from "@nestjs/common";
import { type Actor, type Entity, type EntityDataByType, type Mutation } from "@unite/contracts";
import {
  type Compiled,
  type Design,
  type DesignManifest,
  MAX_ZIP_BYTES,
  releaseHash,
  type TemplateManifest,
  thaw,
} from "@unite/kit/engine";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  account,
  actor as actorTable,
  designSystem,
  entity,
  release,
  template,
} from "../database/schema.js";
import { PagesService } from "../invoices/pages.service.js";
import { EntitiesService } from "../sync/entities.service.js";
import { SyncService } from "../sync/sync.service.js";
import { DrawingService, RefusedError } from "./drawing.service.js";
import { Memory } from "./memory.js";

export type ReleaseKind = "template" | "design_system";
export interface LoadedTemplate extends Compiled {
  manifest: TemplateManifest;
}
const KEPT = 150 * 1024 * 1024;
/** More than anybody makes in a day, also an agent that tries things out. None of them ever goes. */
const MAX_A_DAY = 200;

/** What was uploaded as code. A release is checked once, when it comes in, and never changes after that. */
@Injectable()
export class ReleasesService {
  private readonly loaded = new Memory<LoadedTemplate | Design>(KEPT);
  private readonly loading = new Map<string, Promise<LoadedTemplate | Design>>();

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly drawing: DrawingService,
    private readonly pages: PagesService,
    private readonly entities: EntitiesService,
    private readonly sync: SyncService,
  ) {}

  /**
   * Checks the files, tries them out, and makes a new release of a template or a design system. Without an `entityId`, the
   * template or design system is new as well.
   */
  async publish(
    actor: Actor,
    kind: ReleaseKind,
    zip: Uint8Array,
    given: { entityId?: string | undefined; designSystemId?: string | undefined } = {},
  ): Promise<{ id: string; release: string; isNew: boolean; title: string }> {
    const known = given.entityId && (await this.entities.get(actor, given.entityId));
    if (given.entityId && (!known || known.type !== kind))
      throw new RefusedError(`There is no ${named(kind)} with this id`);
    await this.checkCount(actor);
    const before = (known || undefined) as Entity<"template" | "design_system"> | undefined;
    const { hash, manifest } =
      kind === "design_system"
        ? await this.addDesign(actor, zip, before?.id)
        : await this.addTemplate(actor, zip, await this.designFor(before, given.designSystemId));
    const { name, description } = manifest;
    if (before) {
      const isNew = before.data.release !== hash;
      if (isNew)
        await this.save(actor, {
          op: "update",
          type: kind,
          entityId: before.id,
          data: { release: hash },
        });
      return { id: before.id, release: hash, isNew, title: before.data.title };
    }
    const language = await this.language(actor);
    const said = (text: string | { en: string; de: string }) =>
      typeof text === "string" ? text : text[language];
    const id = randomUUID();
    const data = {
      title: said(name),
      description: said(description),
      release: hash,
      ...(kind === "template" && { designSystemId: given.designSystemId }),
    };
    await this.save(actor, { op: "create", type: kind, entityId: id, data });
    return { id, release: hash, isNew: true, title: data.title };
  }

  private async checkCount({ id }: Actor) {
    const since = sql`now() - interval '1 day'`;
    const count = await this.db.$count(
      release,
      and(eq(release.createdBy, id), gt(release.createdAt, since)),
    );
    if (count >= MAX_A_DAY)
      throw new RefusedError(`More than ${MAX_A_DAY} releases in one day. Go on tomorrow`);
  }

  /** In which language templates are called here: they know both, and a title is in one. Agents do as their person. */
  async language({ id }: Pick<Actor, "id">) {
    const [found] = await this.db
      .select({ language: account.language })
      .from(actorTable)
      .innerJoin(
        account,
        eq(account.actorId, sql`coalesce(${actorTable.ownerId}, ${actorTable.id})`),
      )
      .where(eq(actorTable.id, id));
    return found?.language ?? "en";
  }

  private async save(actor: Actor, change: object) {
    const [result] = await this.sync.push(actor.id, [{ id: randomUUID(), ...change } as Mutation]);
    if (result?.status !== "applied") throw new RefusedError(result?.reason ?? "Nothing was saved");
  }

  /** The release a template is checked with: the latest one of the design system it belongs to. */
  private async designFor(
    before: Entity<"template" | "design_system"> | undefined,
    given: string | undefined,
  ) {
    const own = before && (before.data as EntityDataByType["template"]).designSystemId;
    if (own && given && own !== given)
      throw new RefusedError(
        "A template belongs to one design system. Make a new template instead",
      );
    const id = own ?? given;
    if (!id) throw new RefusedError("Say which design system it belongs to: designSystemId");
    const [found] = await this.db
      .select({ hash: designSystem.release })
      .from(designSystem)
      .where(eq(designSystem.id, id));
    if (!found) throw new RefusedError("There is no design system with this id");
    return found.hash;
  }

  private async addDesign(actor: Actor, zip: Uint8Array, entityId?: string) {
    const packed = await this.drawing.compile("design_system", zip);
    const hash = releaseHash("design_system", packed.hash);
    const existing = await this.manifestOf(hash);
    if (existing) return { hash, manifest: existing as DesignManifest };
    const { manifest, pdf } = await this.drawing.readDesign(packed.compiled);
    if (entityId) await this.tryTemplates(entityId, { ...packed.compiled, manifest });
    await this.keep(actor, { ...packed, hash, kind: "design_system", manifest, pdf });
    return { hash, manifest };
  }

  private async addTemplate(actor: Actor, zip: Uint8Array, designHash: string) {
    const packed = await this.drawing.compile("template", zip);
    const hash = releaseHash("template", packed.hash, designHash);
    const existing = await this.manifestOf(hash);
    if (existing) return { hash, manifest: existing as TemplateManifest };
    const design = await this.design(designHash);
    const { manifest, pdf } = await this.drawing.readTemplate(packed.compiled, design);
    await this.keep(actor, { ...packed, hash, kind: "template", designHash, manifest, pdf });
    return { hash, manifest };
  }

  /** Whatever is made with the design system has to work with the new one as well, or people would find out one by one. */
  private async tryTemplates(designSystemId: string, design: Design) {
    const all = await this.db
      .select({ title: template.title, hash: template.release })
      .from(template)
      .innerJoin(entity, eq(entity.id, template.id))
      .where(and(eq(template.designSystemId, designSystemId), isNull(entity.deletedAt)))
      .orderBy(asc(template.title));
    const broken: string[] = [];
    for (const { title, hash } of all) {
      const made = await this.template(hash);
      try {
        await this.drawing.tryExample({
          template: made,
          design,
          manifest: made.manifest,
          language: "en",
        });
      } catch (error) {
        if (!(error instanceof RefusedError)) throw error;
        broken.push(`${title}: ${error.message}`);
      }
    }
    if (broken.length)
      throw new RefusedError(
        `These templates do not work with it any more. Keep what they use, or change them first:\n${broken.join("\n")}`,
      );
  }

  private async keep(
    actor: Actor | undefined,
    given: {
      hash: string;
      kind: ReleaseKind;
      designHash?: string;
      zip: Uint8Array;
      frozen: Uint8Array;
      manifest: TemplateManifest | DesignManifest;
      pdf: Uint8Array;
    },
  ) {
    const { hash, kind, designHash, zip, frozen, manifest, pdf } = given;
    const preview = await this.pages.first(Buffer.from(pdf));
    await this.add({
      hash,
      kind,
      designHash: designHash ?? null,
      source: Buffer.from(zip),
      compiled: Buffer.from(frozen),
      manifest: manifest as (typeof release.$inferInsert)["manifest"],
      preview,
      createdBy: actor?.id ?? null,
    });
  }

  /** The same files again are the same release. */
  async add(row: typeof release.$inferInsert) {
    await this.db.insert(release).values(row).onConflictDoNothing();
  }

  async manifestOf(hash: string) {
    const [found] = await this.db
      .select({ manifest: release.manifest })
      .from(release)
      .where(eq(release.hash, hash));
    return found?.manifest;
  }

  async template(hash: string): Promise<LoadedTemplate> {
    return (await this.load(hash)) as LoadedTemplate;
  }
  async design(hash: string): Promise<Design> {
    return (await this.load(hash)) as unknown as Design;
  }

  private async load(hash: string) {
    const known = this.loaded.get(hash);
    if (known) return known;
    let work = this.loading.get(hash);
    if (!work) {
      work = this.read(hash).finally(() => this.loading.delete(hash));
      this.loading.set(hash, work);
    }
    return work;
  }

  private async read(hash: string) {
    const [found] = await this.db
      .select({ compiled: release.compiled, manifest: release.manifest })
      .from(release)
      .where(eq(release.hash, hash));
    if (!found) throw new RefusedError("There is no such release");
    const made = { ...thaw(found.compiled), manifest: found.manifest } as LoadedTemplate | Design;
    const sizes = Object.values(made.assets).map(({ bytes }) => bytes.length);
    this.loaded.set(
      hash,
      made,
      sizes.reduce((sum, size) => sum + size, made.code.length * 2),
    );
    return made;
  }

  /** The files as they were uploaded. */
  async source(hash: string) {
    const [found] = await this.db
      .select({ source: release.source, kind: release.kind })
      .from(release)
      .where(eq(release.hash, hash));
    return found;
  }

  async preview(hash: string) {
    const [found] = await this.db
      .select({ preview: release.preview })
      .from(release)
      .where(eq(release.hash, hash));
    return found?.preview;
  }

  /** What it looks like with its example, or for a design system, a page of everything it has. */
  async sample(hash: string, language: "de" | "en"): Promise<Buffer | undefined> {
    const [found] = await this.db
      .select({ kind: release.kind, designHash: release.designHash })
      .from(release)
      .where(eq(release.hash, hash));
    if (!found) return undefined;
    if (!found.designHash) {
      const { pdf } = await this.drawing.specimen(hash, await this.design(hash), language);
      return pdf && Buffer.from(pdf);
    }
    const [made, design] = await Promise.all([this.template(hash), this.design(found.designHash)]);
    const { manifest } = made;
    const { pdf } = await this.drawing.example(`${hash} ${found.designHash}`, {
      template: made,
      design,
      manifest,
      language,
    });
    return pdf && Buffer.from(pdf);
  }
}

const named = (kind: ReleaseKind) => (kind === "template" ? "template" : "design system");

export async function readZip(content: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of content) {
    size += chunk.length;
    if (size > MAX_ZIP_BYTES)
      throw new RefusedError(`The ZIP is too large. It can have ${MAX_ZIP_BYTES / 1024 / 1024} MB`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
