import { createHash } from "node:crypto";
import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { Helper } from "../background/helper.js";

const TIMEOUT_MS = 30_000;
const IDLE_MS = 60_000;
/** Looks good on a card, also on a sharp screen. The same as in `precompile.mjs` of the kit. */
const PREVIEW = 640;
/** Lists show many of them again and again. */
const KEPT = 300;

/** What a PDF looks like, page by page. A PDF inside of a page is shown by some devices only, and by iOS only the first page. */
@Injectable()
export class PagesService implements OnApplicationShutdown {
  private readonly helper = new Helper(new URL("./pages.js", import.meta.url), {}, IDLE_MS);
  private readonly known = new Map<string, Buffer>();

  onApplicationShutdown() {
    this.helper.stop();
  }

  async draw(content: Buffer): Promise<string[]> {
    const pages = await this.helper.call<Uint8Array[]>({ content }, { timeout: TIMEOUT_MS });
    return pages.map((page) => Buffer.from(page).toString("base64"));
  }

  /** Only the first page, and small. */
  async first(content: Buffer): Promise<Buffer> {
    const key = createHash("sha256").update(content).digest("hex");
    const known = this.known.get(key);
    if (known) return known;
    const job = { content, size: PREVIEW };
    const [page] = await this.helper.call<Uint8Array[]>(job, { timeout: TIMEOUT_MS });
    if (!page) throw new Error("A PDF has no pages");
    const picture = Buffer.from(page);
    this.known.set(key, picture);
    const [oldest] = this.known.keys();
    if (this.known.size > KEPT && oldest) this.known.delete(oldest);
    return picture;
  }
}
