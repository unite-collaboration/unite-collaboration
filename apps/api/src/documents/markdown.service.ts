import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { Helper, HelperStoppedError } from "../background/helper.js";
import { type Block, fromMarkdown } from "./body-editor.js";

/** Up to here, nothing takes long, whatever it says. */
const SHORT = 4_000;
/** The longest text anybody has written takes less than a second. */
const TIMEOUT_MS = 15_000;
const IDLE_MS = 60_000;

/** The text has something in it that cannot be read. */
export class UnreadableError extends Error {
  constructor() {
    super(
      "This text could not be read. Is too much of it inside of each other? Send less at once.",
    );
  }
}

/** Turns Markdown into blocks, without letting anybody keep the server busy with it. */
@Injectable()
export class MarkdownService implements OnApplicationShutdown {
  private readonly helper = new Helper(
    new URL("./markdown-reader.js", import.meta.url),
    {},
    IDLE_MS,
  );

  onApplicationShutdown() {
    this.helper.stop();
  }

  async read(text: string): Promise<Block[]> {
    try {
      if (text.length <= SHORT) return fromMarkdown(text);
      return await this.helper.call<Block[]>(text, { timeout: TIMEOUT_MS });
    } catch (error) {
      if (error instanceof HelperStoppedError) throw error;
      throw new UnreadableError();
    }
  }
}
