import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import type { AssetProblem } from "@unite/contracts";
import type { Compiled, Design, DesignManifest, TemplateManifest } from "@unite/kit/engine";
import { Helper, HelperCrashedError } from "../background/helper.js";
import type { DrawJob, Drawn } from "./draw.js";
import type { PrepareJob } from "./prepare.js";

const PREPARE_MS = 60_000;
const DRAW_MS = 40_000;
const IDLE_MS = 5 * 60_000;
const KEPT_PICTURES = 60;
const KEPT_DRAWINGS = 60;

/** Something is wrong with what somebody has made, and the message is for them. */
export class RefusedError extends Error {}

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

/** Keeps the latest few. */
class Memory<T> {
  private readonly values = new Map<string, T>();
  constructor(private readonly size: number) {}
  get(key: string) {
    const value = this.values.get(key);
    if (value !== undefined) this.set(key, value);
    return value;
  }
  set(key: string, value: T) {
    this.values.delete(key);
    this.values.set(key, value);
    const [oldest] = this.values.keys();
    if (this.values.size > this.size && oldest !== undefined) this.values.delete(oldest);
  }
}

/** Everything that opens uploads or runs their code, each in a process of its own. */
@Injectable()
export class DrawingService implements OnApplicationShutdown {
  private readonly preparing = new Helper(new URL("./prepare.js", import.meta.url), {}, IDLE_MS);
  private readonly drawing = new Helper(new URL("./draw.js", import.meta.url), {}, IDLE_MS, [
    "--permission",
    `--allow-fs-read=${programFolder()}`,
    // Of all that it needs, only this writes a warning at each start.
    "--disable-warning=ExperimentalWarning",
  ]);
  private readonly pictures = new Memory<Uint8Array>(KEPT_PICTURES);
  private readonly drawn = new Memory<Drawn>(KEPT_DRAWINGS);

  onApplicationShutdown() {
    this.preparing.stop();
    this.drawing.stop();
  }

  compile(kind: "template" | "design_system", zip: Uint8Array) {
    return this.prepare<{ zip: Uint8Array; hash: string; compiled: Compiled }>({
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
    this.pictures.set(name, picture);
    return picture;
  }

  readDesign = (design: Compiled) =>
    this.run<{ manifest: DesignManifest; pdf: Uint8Array }>({ task: "read_design", design });
  readTemplate = (template: Compiled, design: Design) =>
    this.run<{ manifest: TemplateManifest; pdf: Uint8Array }>({
      task: "read_template",
      template,
      design,
    });
  example = (job: Omit<Extract<DrawJob, { task: "example" }>, "task">) =>
    this.run<{ pdf: Uint8Array }>({ task: "example", ...job });
  specimen = (design: Design, language: "de" | "en") =>
    this.run<{ pdf: Uint8Array }>({ task: "specimen", design, language });
  start = (job: Omit<Extract<DrawJob, { task: "start" }>, "task">) =>
    this.run<{ config: unknown }>({ task: "start", ...job });

  /** `releases` name the code. With them and the rest being the same, the result is the same. */
  async draw(
    releases: string,
    { images, ...job }: DrawRequest,
  ): Promise<{ pdf?: Uint8Array; problems: AssetProblem[]; words: string }> {
    const { template: _, design: __, ...said } = job;
    const key = createHash("sha256")
      .update(JSON.stringify([releases, said, [...images].map(([id, { length }]) => [id, length])]))
      .digest("hex");
    const known = this.drawn.get(key);
    if (known) return known;
    const drawn = await this.run<Drawn>({ task: "draw", ...job, images });
    this.drawn.set(key, drawn);
    return drawn;
  }

  private prepare = <T>(job: PrepareJob) => ask<T>(this.preparing, job, PREPARE_MS);
  private run = <T>(job: DrawJob) => ask<T>(this.drawing, job, DRAW_MS);
}

async function ask<T>(helper: Helper, job: object, timeout: number): Promise<T> {
  try {
    const answer = await helper.call<T | { refused: string }>(job, { timeout });
    if (answer && typeof answer === "object" && "refused" in answer)
      throw new RefusedError(answer.refused);
    return answer as T;
  } catch (error) {
    if (error instanceof HelperCrashedError)
      throw new RefusedError("This took too long or needed too much memory, so it was stopped");
    throw error;
  }
}
