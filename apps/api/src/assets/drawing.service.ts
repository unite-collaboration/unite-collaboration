import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Compiled, Design, DesignManifest, TemplateManifest } from "@unite/kit/engine";
import { libraryIndex } from "@unite/kit/library";
import { Helper, HelperCrashedError } from "../background/helper.js";
import type { DrawJob, Drawn } from "./draw.js";
import { Memory } from "./memory.js";
import type { PrepareJob } from "./prepare.js";

const PREPARE_MS = 60_000;
const DRAW_MS = 40_000;
const IDLE_MS = 5 * 60_000;
const MB = 1024 * 1024;
const KEPT_PICTURES = 80 * MB;
const KEPT_DRAWINGS = 80 * MB;
/** How long a refusal is remembered, so that every card that shows it does not try again. */
const REFUSED_MS = 5 * 60_000;
/** More than people could cause by working. */
const MAX_WAITING = 100;

/** Something is wrong with what somebody has made, and the message is for them. */
export class RefusedError extends Error {}
class SlowError extends RefusedError {}

/** Nothing is wrong, and it works a little later. Never a reason to draw something in another way. */
export class BusyError extends ServiceUnavailableException {
  constructor() {
    super("There is a lot to draw right now. Try again in a minute");
  }
}

export type DrawRequest = Omit<Extract<DrawJob, { task: "draw" }>, "task">;

/** The folder with the program and all its packages, which is all that drawing may read. */
function programFolder() {
  let folder = dirname(fileURLToPath(import.meta.url));
  while (dirname(folder) !== folder) {
    if (existsSync(join(folder, "node_modules", ".pnpm"))) return folder;
    folder = dirname(folder);
  }
  // Nobody knows where the packages are, so it can only be told what it must not do.
  return "*";
}

/** Everything that opens uploads or runs their code, each in a process of its own. */
@Injectable()
export class DrawingService implements OnApplicationShutdown {
  private readonly preparing = new Helper(new URL("./prepare.js", import.meta.url), {}, IDLE_MS);
  /** What comes with unite never waits for what somebody has uploaded: invoices have to go out. */
  private readonly own = drawingHelper();
  private readonly uploaded = drawingHelper();
  private readonly pictures = new Memory<Uint8Array>(KEPT_PICTURES);
  private readonly drawn = new Memory<Drawn>(KEPT_DRAWINGS);
  /** What is being drawn right now, so that nobody draws the same at the same time. */
  private readonly pending = new Map<string, Promise<Drawn>>();
  /** Until when something is not tried again, and why. By what was to be drawn, and if it was slow, by its code. */
  private readonly refused = new Map<string, { until: number; error: RefusedError }>();

  onApplicationShutdown() {
    this.preparing.stop();
    this.own.stop();
    this.uploaded.stop();
  }

  compile(kind: "template" | "design_system", zip: Uint8Array) {
    return this.prepare<{
      zip: Uint8Array;
      hash: string;
      compiled: Compiled;
      /** For the database. */
      frozen: Uint8Array;
    }>({
      task: "compile",
      kind,
      zip,
    });
  }

  /** A picture the way it can be drawn. `name` is the hash of its content. */
  async picture(name: string, read: () => Promise<Uint8Array | undefined>) {
    const known = this.pictures.get(name);
    if (known) return known;
    const bytes = await read();
    if (!bytes) return undefined;
    const { picture } = await this.prepare<{ picture: Uint8Array }>({ task: "picture", bytes });
    this.pictures.set(name, picture, picture.length);
    return picture;
  }

  readDesign = (design: Compiled) =>
    run<{ manifest: DesignManifest; pdf: Uint8Array }>(this.uploaded, {
      task: "read_design",
      design,
    });
  readTemplate = (template: Compiled, design: Design) =>
    run<{ manifest: TemplateManifest; pdf: Uint8Array }>(this.uploaded, {
      task: "read_template",
      template,
      design,
    });
  /** Only tried, and not kept. */
  tryExample = (job: ExampleJob) =>
    run<{ pdf: Uint8Array }>(this.uploaded, { task: "example", ...job });
  start = async (release: string, job: Omit<Extract<DrawJob, { task: "start" }>, "task">) =>
    run<{ config: unknown }>(await this.helperFor(release), { task: "start", ...job });

  /* `releases` name the code, that of a template first. With them and the rest being the same, the result is the same. */
  example = (releases: string, job: ExampleJob) =>
    this.once(releases, `example ${job.language}`, { task: "example", ...job });
  specimen = (releases: string, design: Design, language: "de" | "en") =>
    this.once(releases, `specimen ${language}`, { task: "specimen", design, language });
  draw(releases: string, job: DrawRequest) {
    const { template: _, design: __, images, ...said } = job;
    const seen = [...images].map(([id, { length }]) => [id, length]);
    return this.once(releases, JSON.stringify([said, seen]), { task: "draw", ...job });
  }

  private async once(releases: string, what: string, job: DrawJob): Promise<Drawn> {
    const key = createHash("sha256").update(`${releases} ${what}`).digest("hex");
    const known = this.drawn.get(key);
    if (known) return known;
    for (const each of [key, releases]) {
      const refused = this.refused.get(each);
      if (refused && refused.until > Date.now()) throw refused.error;
      this.refused.delete(each);
    }
    let work = this.pending.get(key);
    if (!work) {
      work = this.helperFor(releases).then((helper) => run<Drawn>(helper, job));
      this.pending.set(key, work);
      work
        .then(
          (drawn) => {
            const size = (drawn.pdf?.length ?? 0) + (drawn.words?.length ?? 0) * 2 + 1_000;
            this.drawn.set(key, drawn, size);
          },
          (error) => {
            if (!(error instanceof RefusedError)) return;
            if (this.refused.size > 1_000) this.refused.clear();
            this.refused.set(error instanceof SlowError ? releases : key, {
              until: Date.now() + REFUSED_MS,
              error,
            });
          },
        )
        .finally(() => this.pending.delete(key));
    }
    return work;
  }

  private async helperFor(releases: string) {
    const { designs, templates } = await libraryIndex();
    const known = new Set([...designs, ...templates].map(({ hash }) => hash));
    return releases.split(" ").every((hash) => known.has(hash)) ? this.own : this.uploaded;
  }

  private prepare = <T>(job: PrepareJob) => ask<T>(this.preparing, job, PREPARE_MS);
}

type ExampleJob = Omit<Extract<DrawJob, { task: "example" }>, "task">;

const drawingHelper = () =>
  new Helper(new URL("./draw.js", import.meta.url), {}, IDLE_MS, [
    "--permission",
    `--allow-fs-read=${programFolder()}`,
    // Of all that it needs, only this writes a warning at each start.
    "--disable-warning=ExperimentalWarning",
  ]);

const run = <T>(helper: Helper, job: DrawJob) => ask<T>(helper, job, DRAW_MS);

async function ask<T>(helper: Helper, job: object, timeout: number): Promise<T> {
  if (helper.length >= MAX_WAITING) throw new BusyError();
  try {
    const answer = await helper.call<T | { refused: string; cause?: string; isSlow?: boolean }>(
      job,
      { timeout },
    );
    if (answer && typeof answer === "object" && "refused" in answer) {
      if (answer.cause) new Logger("Drawing").warn(answer.cause);
      throw answer.isSlow ? new SlowError(answer.refused) : new RefusedError(answer.refused);
    }
    return answer as T;
  } catch (error) {
    if (error instanceof HelperCrashedError)
      throw new SlowError("This took too long or needed too much memory, so it was stopped");
    throw error;
  }
}
