import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { Injectable, NotFoundException } from "@nestjs/common";
import type { Dates, EntityDataByType, Mutation, Origin } from "@unite/contracts";
import { newSecret } from "../accounts/secrets.js";
import { ActorsService } from "../actors/actors.service.js";
import { publicUrl } from "../public-url.js";
import { SyncService } from "../sync/sync.service.js";
import { FilesService, UploadError } from "./files.service.js";

const LIFETIME_MS = 15 * 60_000;
const MAX_WAITING = 1_000;

export interface PlannedFile {
  data: Partial<EntityDataByType["file"]> & { name: string; mimeType: string };
  dates: Dates;
  origin: Origin;
}

/**
 * Addresses to which a file can be sent once, without a token of its own. Agents often work where they have no
 * access to theirs, and a file does not fit into a tool call. In memory, as there is only one server: after a
 * restart, they ask for a new one.
 */
@Injectable()
export class UploadsService {
  private readonly planned = new Map<string, { actorId: string; file: PlannedFile; end: number }>();

  constructor(
    private readonly files: FilesService,
    private readonly sync: SyncService,
    private readonly actors: ActorsService,
  ) {}

  plan(actorId: string, file: PlannedFile) {
    const now = Date.now();
    for (const [secret, { end }] of this.planned) if (end < now) this.planned.delete(secret);
    // The oldest goes. Whoever still wanted to use it asks again.
    const [oldest] = this.planned.keys();
    if (oldest && this.planned.size >= MAX_WAITING) this.planned.delete(oldest);
    const secret = newSecret("");
    const end = now + LIFETIME_MS;
    this.planned.set(secret, { actorId, file, end });
    const url = new URL(`/api/uploads/${secret}`, publicUrl());
    return { url: url.href, domain: url.hostname, validUntil: new Date(end).toISOString() };
  }

  /** Takes the content, and makes the file it was planned for. */
  async take(secret: string, content: Readable): Promise<{ id: string; size: number }> {
    const plan = this.planned.get(secret);
    this.planned.delete(secret);
    const actor = plan && plan.end > Date.now() && (await this.actors.find(plan.actorId));
    if (!plan || !actor || actor.disabled) {
      throw new NotFoundException("This address is not valid any more. Ask for a new one");
    }
    const { data, dates, origin } = plan.file;
    let received: { hash: string; size: number };
    try {
      received = await this.files.receive(content);
    } catch (error) {
      // The connection may have broken, so it can be tried again.
      this.planned.set(secret, plan);
      throw error;
    }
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
    if (result?.status !== "applied") throw new UploadError(result?.reason ?? "Nothing was saved");
    return { id: entityId, size: received.size };
  }
}
