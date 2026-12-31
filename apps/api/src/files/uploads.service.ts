import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { setTimeout as pause } from "node:timers/promises";
import { Injectable, NotFoundException, type OnApplicationShutdown } from "@nestjs/common";
import type { Actor, Dates, EntityDataByType, Mutation, Origin } from "@unite/contracts";
import { newSecret } from "../accounts/secrets.js";
import { ActorsService } from "../actors/actors.service.js";
import { RefusedError as CodeError } from "../assets/drawing.service.js";
import { ReleasesService, readZip } from "../assets/releases.service.js";
import { ImportFileService, type ImportResult } from "../mcp/import-file.service.js";
import { publicUrl } from "../public-url.js";
import { SyncService } from "../sync/sync.service.js";
import { FilesService, UploadError } from "./files.service.js";

const LIFETIME_MS = 15 * 60_000;
const MAX_WAITING = 1_000;
/** It has to fit into memory. Transcripts of a hundred meetings are about 10 MB. */
const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
/** Whoever is between here and there may give up on an answer that takes a minute. */
const ANSWER_MS = 20_000;
/** How long somebody can ask what became of an import. */
const KEPT_MS = 60 * 60_000;

export interface PlannedFile {
  data: Partial<EntityDataByType["file"]> & { name: string; mimeType: string };
  dates: Dates;
  origin: Origin;
}
type Release = Parameters<ReleasesService["publish"]>;
type Plan = { actorId: string; end: number } & (
  | { file: PlannedFile }
  | { importId: string }
  | { kind: Release[1]; target: Release[3] }
);

type Progress =
  | { state: "running"; done: number; total: number }
  | ({ state: "done" } & ImportResult)
  | { state: "failed"; error: string };

/**
 * Addresses to which a file can be sent once, without a token of its own. Agents often work where they have no
 * access to theirs, and a file does not fit into a tool call. In memory, as there is only one server: after a
 * restart, they ask for a new one, and send an import once more.
 */
@Injectable()
export class UploadsService implements OnApplicationShutdown {
  private readonly planned = new Map<string, Plan>();
  private readonly imports = new Map<string, { progress: Progress; work: Promise<void> }>();
  private isStopping = false;

  constructor(
    private readonly files: FilesService,
    private readonly sync: SyncService,
    private readonly actors: ActorsService,
    private readonly importFile: ImportFileService,
    private readonly releases: ReleasesService,
  ) {}

  async onApplicationShutdown() {
    this.isStopping = true;
    await Promise.all([...this.imports.values()].map(({ work }) => work));
  }

  plan(actorId: string, file: PlannedFile) {
    return this.give({ actorId, file, end: Date.now() + LIFETIME_MS });
  }

  /** Every import has a name, so that it can be taken back, and nobody hears about each of its records. */
  planImport(actorId: string, importId = `import-${new Date().toISOString()}`) {
    return { ...this.give({ actorId, importId, end: Date.now() + LIFETIME_MS }), importId };
  }

  /** The code of a template or a design system, as a ZIP. */
  planRelease(actorId: string, kind: Release[1], target: Release[3]) {
    return this.give({ actorId, kind, target, end: Date.now() + LIFETIME_MS });
  }

  private give(plan: Plan) {
    const now = Date.now();
    for (const [secret, { end }] of this.planned) if (end < now) this.planned.delete(secret);
    // The oldest goes. Whoever still wanted to use it asks again.
    const [oldest] = this.planned.keys();
    if (oldest && this.planned.size >= MAX_WAITING) this.planned.delete(oldest);
    const secret = newSecret("");
    this.planned.set(secret, plan);
    const url = new URL(`/api/uploads/${secret}`, publicUrl());
    return { url: url.href, domain: url.hostname, validUntil: new Date(plan.end).toISOString() };
  }

  /** Takes the content, and makes of it what it was planned for. */
  async take(secret: string, content: Readable): Promise<{ id: string } | Progress> {
    const plan = this.planned.get(secret);
    this.planned.delete(secret);
    const actor = plan && plan.end > Date.now() && (await this.actors.find(plan.actorId));
    if (!plan || !actor || actor.disabled) {
      throw new NotFoundException("This address is not valid any more. Ask for a new one");
    }
    try {
      if ("importId" in plan) {
        const text = await readText(content);
        return await this.startImport(secret, actor, text, plan.importId);
      }
      if ("kind" in plan) return await this.publish(actor, plan.kind, content, plan.target);
      const received = await this.files.receive(content);
      return await this.addFile(actor, plan.file, received);
    } catch (error) {
      // The connection may have broken, so it can be tried again.
      if (!(error instanceof RefusedError)) this.planned.set(secret, plan);
      throw error;
    }
  }

  progressOf(secret: string): Progress {
    const found = this.imports.get(secret);
    if (!found) throw new NotFoundException("There is no import with this address");
    return found.progress;
  }

  private async publish(actor: Actor, kind: Release[1], content: Readable, target: Release[3]) {
    try {
      return await this.releases.publish(actor, kind, await readZip(content), target);
    } catch (error) {
      if (error instanceof CodeError) throw new RefusedError(error.message);
      throw error;
    }
  }

  private async addFile(
    actor: Actor,
    { data, dates, origin }: PlannedFile,
    received: { hash: string; size: number },
  ) {
    const entityId = randomUUID();
    const change = {
      id: randomUUID(),
      op: "create",
      type: "file",
      entityId,
      data: { ...data, ...received },
      dates,
      origin,
    } as Mutation;
    const [result] = await this.sync.push(actor.id, [change]);
    if (result?.status !== "applied") throw new RefusedError(result?.reason ?? "Nothing was saved");
    return { id: entityId, size: received.size };
  }

  /** Goes on when nobody waits for it any more. */
  private async startImport(secret: string, actor: Actor, text: string, importId: string) {
    const job = { progress: { state: "running", done: 0, total: 0 } as Progress };
    const work = this.importFile
      .run(actor, text, importId, async (done, total) => {
        if (this.isStopping) throw new Error("The server is stopping");
        // It can take minutes, and access can end in the meantime.
        const current = await this.actors.find(actor.id);
        if (!current || current.disabled)
          throw new Error("Whoever started it has no access any more");
        job.progress = { state: "running", done, total };
      })
      .then(
        (result) => {
          job.progress = { state: "done", ...result };
        },
        (error) => {
          console.error("An import was not finished:", error);
          const text = "It was not finished. Send it again: what has an externalId is only updated";
          job.progress = { state: "failed", error: text };
        },
      );
    const kept = Object.assign(job, { work });
    this.imports.set(secret, kept);
    void work.then(() => setTimeout(() => this.imports.delete(secret), KEPT_MS).unref());
    const waiting = new AbortController();
    await Promise.race([
      work,
      pause(ANSWER_MS, undefined, { signal: waiting.signal, ref: false }).catch(() => undefined),
    ]);
    waiting.abort();
    return kept.progress;
  }
}

/** Trying again would not help. */
class RefusedError extends UploadError {}

async function readText(content: Readable): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of content) {
    size += chunk.length;
    if (size > MAX_IMPORT_BYTES) {
      throw new UploadError(
        `The file is too large. Send up to ${MAX_IMPORT_BYTES / 1024 / 1024} MB at once`,
      );
    }
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
