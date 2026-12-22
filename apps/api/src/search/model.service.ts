import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { Helper } from "../background/helper.js";
import { VECTOR_SIZE } from "../database/schema.js";

const DOWNLOAD_TIMEOUT_MS = 60 * 60_000;
const EMBED_TIMEOUT_MS = 2 * 60_000;
const QUERY_TIMEOUT_MS = 30_000;
/** Loading takes two seconds, so there is no need to hold on to a gigabyte of memory. */
const IDLE_MS = 10 * 60_000;
/** Enough to load the model from the disk after a restart, but not to download it. */
const QUERY_WAIT_MS = 5_000;
/** How long searches leave the model alone after it could not be loaded. */
const RETRY_MS = 5 * 60_000;

/** The language model behind "related" results. Everything else works without it. */
@Injectable()
export class ModelService implements OnApplicationShutdown {
  readonly enabled = process.env.SEARCH_MODEL !== "off";
  private ready = false;
  private loading: Promise<void> | undefined;
  private failedAt = Number.NEGATIVE_INFINITY;
  private readonly helper = new Helper(
    new URL("./model.js", import.meta.url),
    process.env.MODEL_CACHE ? { MODEL_CACHE: process.env.MODEL_CACHE } : {},
    IDLE_MS,
  );

  /** Downloads the model the first time. */
  async prepare() {
    if (this.ready) return;
    this.loading ??= this.load().finally(() => {
      this.loading = undefined;
    });
    await this.loading;
  }

  async ofPassage(title: string, text: string): Promise<number[]> {
    return this.embed({ text: `title: ${title || "none"} | text: ${text}` });
  }

  async ofImage(image: Buffer): Promise<number[]> {
    return this.embed({ image });
  }

  /** Undefined as long as the model is not there. Searching must not wait for a download. */
  async ofQuery(text: string): Promise<number[] | undefined> {
    if (!this.enabled) return undefined;
    if (!this.ready && performance.now() - this.failedAt > RETRY_MS) {
      const waited = new Promise((done) => setTimeout(done, QUERY_WAIT_MS).unref());
      await Promise.race([this.prepare(), waited]);
    }
    if (!this.ready) return undefined;
    return this.embed({ text: `task: search result | query: ${text}` }, QUERY_TIMEOUT_MS, true);
  }

  onApplicationShutdown() {
    this.helper.stop();
  }

  private async load() {
    try {
      await this.helper.call({ load: true }, { timeout: DOWNLOAD_TIMEOUT_MS });
      this.ready = true;
    } catch (error) {
      this.failedAt = performance.now();
      throw error;
    }
  }

  private async embed(input: object, timeout = EMBED_TIMEOUT_MS, urgent = false) {
    const message = { inputs: [input], size: VECTOR_SIZE };
    const [vector] = await this.helper.call<number[][]>(message, { timeout, urgent });
    if (vector?.length !== VECTOR_SIZE) throw new Error("The model gave no answer");
    return vector;
  }
}
