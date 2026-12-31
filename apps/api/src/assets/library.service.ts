import { createHash, randomUUID } from "node:crypto";
import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import type { Actor, LibraryEntry, Mutation } from "@unite/contracts";
import { libraryIndex, libraryPreview, libraryRelease } from "@unite/kit/library";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Subscription } from "rxjs";
import { Loop } from "../background/loop.js";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import {
  actor as actorTable,
  designSystem,
  entity,
  erased,
  release,
  template,
} from "../database/schema.js";
import { SyncService } from "../sync/sync.service.js";
import { RefusedError } from "./drawing.service.js";
import { ReleasesService } from "./releases.service.js";

const RETRY_MS = 60_000;
const SETTLED_MS = 5_000;

/** Always the same id for the same template, so that it never comes twice, and not again once somebody has erased it. */
function idOf(key: string) {
  const hash = createHash("sha256").update(`unite library ${key}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/**
 * The templates that come with unite. Some are there from the first day, the others whenever somebody wants them. After that they
 * are like any other. A new version of unite brings new releases of those nobody has published something else for.
 */
@Injectable()
export class LibraryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private isDone = false;
  private timer: NodeJS.Timeout | undefined;
  private subscription: Subscription | undefined;
  private readonly loop = new Loop("library", () => this.settle(), RETRY_MS);

  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly releases: ReleasesService,
    private readonly sync: SyncService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.LIBRARY === "off") return;
    this.loop.wake();
    // On a new server, there is nobody yet who could have made them.
    this.subscription = this.sync.changes.subscribe(() => {
      if (!this.isDone) this.loop.wake();
    });
  }

  async onApplicationShutdown() {
    this.subscription?.unsubscribe();
    clearTimeout(this.timer);
    await this.loop.stop();
  }

  private async settle(): Promise<boolean> {
    if (this.isDone) return false;
    const [first] = await this.db
      .select({ id: actorTable.id, createdAt: actorTable.createdAt })
      .from(actorTable)
      .where(and(eq(actorTable.kind, "human"), isNull(actorTable.disabledAt)))
      .orderBy(asc(actorTable.createdAt), asc(actorTable.id))
      .limit(1);
    if (!first) return false;
    const age = Date.now() - first.createdAt.getTime();
    if (age < SETTLED_MS) {
      // Their app is about to say in which language they use it.
      this.timer = setTimeout(this.loop.wake, SETTLED_MS - age).unref();
      return false;
    }
    const { designs, templates } = await libraryIndex();
    for (const { key } of designs) await this.settleOne(first.id, "design_system", key);
    for (const { key, isStarter } of templates)
      await this.settleOne(first.id, "template", key, isStarter);
    this.isDone = true;
    return false;
  }

  /** Puts it there if it is new, and brings its latest release if nobody has changed it. */
  private async settleOne(
    actorId: string,
    kind: "template" | "design_system",
    key: string,
    isWanted = true,
  ) {
    const id = idOf(key);
    const table = kind === "template" ? template : designSystem;
    const [found] = await this.db
      .select({ hash: table.release, createdBy: release.createdBy })
      .from(table)
      .innerJoin(release, eq(release.hash, table.release))
      .where(eq(table.id, id));
    if (!found) return isWanted ? this.create(actorId, kind, key) : undefined;
    const hash = await this.ensure(key);
    // Somebody has published something of their own. Theirs stays.
    if (found.hash === hash || found.createdBy) return;
    const change = { op: "update", type: kind, entityId: id, data: { release: hash } };
    await this.push(actorId, change);
  }

  private async create(actorId: string, kind: "template" | "design_system", key: string) {
    const id = idOf(key);
    const [gone] = await this.db.select().from(erased).where(eq(erased.id, id));
    if (gone) return;
    const hash = await this.ensure(key);
    const manifest = await this.releases.manifestOf(hash);
    if (!manifest) throw new Error(`Release ${hash} is not there`);
    const language = await this.releases.language({ id: actorId });
    const said = (text: string | { en: string; de: string }) =>
      typeof text === "string" ? text : text[language];
    const data = {
      title: said(manifest.name),
      description: said(manifest.description),
      release: hash,
      ...(kind === "template" && { designSystemId: idOf(key.split("/")[0] ?? "") }),
    };
    // It is no news, and nobody made it today.
    const origin = { importId: "library" };
    await this.push(actorId, { op: "create", type: kind, entityId: id, data, origin });
  }

  private async push(actorId: string, change: object) {
    const [result] = await this.sync.push(actorId, [{ id: randomUUID(), ...change } as Mutation]);
    if (result?.status !== "applied") throw new RefusedError(result?.reason ?? "Nothing was saved");
  }

  /** Its latest release, which is in the database after that. */
  async ensure(key: string): Promise<string> {
    const { designs, templates } = await libraryIndex();
    const made = templates.find((each) => each.key === key);
    const found = made ?? designs.find((each) => each.key === key);
    if (!found) throw new RefusedError(`There is no ${key} in the library`);
    if (made) await this.ensure(made.design);
    const { hash } = found;
    if (await this.releases.manifestOf(hash)) return hash;
    const content = await libraryRelease(hash);
    await this.releases.add({
      ...content,
      manifest: content.manifest as (typeof release.$inferInsert)["manifest"],
      hash,
      kind: made ? "template" : "design_system",
      designHash: made?.designHash ?? null,
    });
    return hash;
  }

  /** The releases of a template that unite comes with, whatever happened to it here. */
  async builtIn(key: string) {
    const templateRelease = await this.ensure(key);
    const { templates } = await libraryIndex();
    const designRelease = templates.find((each) => each.key === key)?.designHash;
    if (!designRelease) throw new Error(`${key} has no design system`);
    return { templateRelease, designRelease, config: null };
  }

  async list(): Promise<LibraryEntry[]> {
    const { designs, templates } = await libraryIndex();
    const ids = templates.map(({ key }) => idOf(key));
    const here = await this.db
      .select({ id: entity.id })
      .from(entity)
      .where(and(inArray(entity.id, ids), isNull(entity.deletedAt)));
    const present = new Set(here.map(({ id }) => id));
    return templates.map(({ key, design, name, description, records, needsRecord, prints }) => {
      const id = idOf(key);
      return {
        key,
        design: designs.find((each) => each.key === design)?.name ?? design,
        name,
        description,
        records,
        needsRecord,
        ...(prints && { prints }),
        ...(present.has(id) && { templateId: id }),
      };
    });
  }

  async preview(key: string) {
    const found = (await libraryIndex()).templates.find((each) => each.key === key);
    return found && libraryPreview(found.hash);
  }

  /** Makes a template of it. Its design system comes along if it is not there. */
  async take(actor: Actor, key: string): Promise<{ id: string }> {
    const { templates } = await libraryIndex();
    const found = templates.find((each) => each.key === key);
    if (!found) throw new RefusedError(`There is no ${key} in the library`);
    for (const [kind, each] of [
      ["design_system", found.design],
      ["template", key],
    ] as const) {
      const id = idOf(each);
      const [known] = await this.db
        .select({ deletedAt: entity.deletedAt, version: entity.version })
        .from(entity)
        .where(eq(entity.id, id));
      if (known?.deletedAt)
        await this.push(actor.id, {
          op: "restore",
          type: kind,
          entityId: id,
          version: known.version,
        });
      else if (!known) await this.create(actor.id, kind, each);
    }
    const id = idOf(key);
    const [made] = await this.db.select({ id: entity.id }).from(entity).where(eq(entity.id, id));
    if (!made)
      throw new RefusedError("It was deleted for good. Upload its files to have it once more");
    return { id };
  }
}
