import { EMPTY_BODY, EMPTY_PARTS } from "@unite/contracts";
import * as Y from "yjs";
import { fromBase64, toBase64 } from "./base64.js";

/** Key presses within this time travel together. */
const COLLECT_MS = 100;
/** Marks changes that came from the server, the disk or another tab. */
const REMOTE = Symbol("remote");

/**
 * The open text of an entity. Bind `doc` to an editor: what is written there is saved and sent, and
 * what others write appears in it.
 */
export class Body {
  readonly doc = new Y.Doc();
  private unsaved: Uint8Array[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly save: (update: string) => Promise<void>,
    private readonly onClose: () => void,
  ) {
    this.receive([EMPTY_BODY, EMPTY_PARTS]);
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === REMOTE) return;
      this.unsaved.push(update);
      this.timer ??= setTimeout(() => void this.flush(), COLLECT_MS);
    });
  }

  /** Applying the same update again has no effect, so callers need not keep track. */
  receive(updates: string[]) {
    for (const update of updates) Y.applyUpdate(this.doc, fromBase64(update), REMOTE);
  }

  /** Saves what was written in the last moment. Call it before the page goes away. */
  async flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const updates = this.unsaved.splice(0);
    if (updates.length) await this.save(toBase64(Y.mergeUpdates(updates)));
  }

  close() {
    void this.flush();
    this.onClose();
    this.doc.destroy();
  }
}
