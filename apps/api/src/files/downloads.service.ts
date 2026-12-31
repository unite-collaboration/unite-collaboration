import type { Readable } from "node:stream";
import { Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { Actor } from "@unite/contracts";
import { newSecret } from "../accounts/secrets.js";
import { ActorsService } from "../actors/actors.service.js";
import { AssetsService, UnfitError } from "../assets/assets.service.js";
import { InvoicesService } from "../invoices/invoices.service.js";
import { ProposalsService } from "../invoices/proposals.service.js";
import { publicUrl } from "../public-url.js";
import { EntitiesService } from "../sync/entities.service.js";
import { FilesService } from "./files.service.js";

const LIFETIME_MS = 15 * 60_000;
const MAX_WAITING = 5_000;

interface Download {
  name: string;
  mimeType: string;
  length?: number | undefined;
  content: Readable | Buffer;
}

/**
 * Addresses from which a file can be fetched without a token of its own, the other way round from `UploadsService`:
 * agents often work where they have no access to theirs, and an original does not fit into an answer. They work for some
 * minutes and more than once, as a connection may break. Who may see what is decided anew each time.
 */
@Injectable()
export class DownloadsService {
  private readonly planned = new Map<string, { actorId: string; id: string; end: number }>();

  constructor(
    private readonly actors: ActorsService,
    private readonly entities: EntitiesService,
    private readonly files: FilesService,
    private readonly invoices: InvoicesService,
    private readonly proposals: ProposalsService,
    private readonly assets: AssetsService,
  ) {}

  /** One for each that is a file, an asset, an invoice or a proposal and that this reader can see. */
  async plan(reader: Actor, ids: string[]) {
    const now = Date.now();
    for (const [secret, { end }] of this.planned) if (end < now) this.planned.delete(secret);
    const files = [];
    const missing: string[] = [];
    for (const id of new Set(ids)) {
      const found = await this.entities.get(reader, id);
      if (!found || !["file", "invoice", "proposal", "asset"].includes(found.type)) {
        missing.push(id);
        continue;
      }
      const url = this.give(reader.id, id, now + LIFETIME_MS);
      if ("hash" in found.data) {
        const { name, mimeType, size } = found.data;
        files.push({ id, name, mimeType, size, url });
      } else {
        const number = "number" in found.data ? found.data.number : null;
        files.push({ id, ...(number && { number }), mimeType: "application/pdf", url });
      }
    }
    return {
      files,
      ...(missing.length > 0 && { missing }),
      domain: publicUrl().hostname,
      validUntil: new Date(now + LIFETIME_MS).toISOString(),
    };
  }

  private give(actorId: string, id: string, end: number) {
    // The oldest goes. Whoever still wanted to use it asks again.
    const [oldest] = this.planned.keys();
    if (oldest && this.planned.size >= MAX_WAITING) this.planned.delete(oldest);
    const secret = newSecret("");
    this.planned.set(secret, { actorId, id, end });
    return new URL(`/api/downloads/${secret}`, publicUrl()).href;
  }

  async open(secret: string): Promise<Download> {
    const plan = this.planned.get(secret);
    const reader = plan && plan.end > Date.now() && (await this.actors.find(plan.actorId));
    const found = plan && reader && !reader.disabled ? await this.read(reader, plan.id) : undefined;
    if (!found)
      throw new NotFoundException("This address is not valid any more. Ask for a new one");
    return found;
  }

  private async read(reader: Actor, id: string): Promise<Download | undefined> {
    const opened = await this.files.open(reader, id);
    if (opened) {
      const { name, mimeType } = opened.file;
      return { name, mimeType, length: opened.length, content: opened.stream };
    }
    const asset = await this.assets.draw(reader, id);
    // Something that is not right yet should not get to anybody.
    if (asset?.problems.length)
      throw new UnprocessableEntityException(new UnfitError(asset.problems).message);
    const pdf =
      asset ?? (await this.invoices.pdf(reader, id)) ?? (await this.proposals.pdf(reader, id));
    if (!pdf?.content) return undefined;
    const { name, content } = pdf;
    return { name, content, mimeType: "application/pdf", length: content.length };
  }
}
