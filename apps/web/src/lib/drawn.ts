import type { PdfPages } from "@unite/contracts";
import { request } from "./api";

export interface Drawn {
  pages?: PdfPages;
  /** Of what the pages are a picture. */
  version?: string;
  /** Why there is nothing to see. */
  failure?: string;
}

const NOTHING: Drawn = {};

/**
 * Pages the server draws, shared by everything that shows them. Only one drawing of the same thing is on its way at a time. What
 * was asked for meanwhile comes after it, and only the latest of it.
 */
class Drawing {
  value = NOTHING;
  private wanted = "";
  private isBusy = false;
  readonly listeners = new Set<() => void>();

  constructor(private readonly path: string) {}

  ask(version: string) {
    if (this.wanted === version && !this.value.failure) return;
    this.wanted = version;
    void this.draw();
  }

  private async draw() {
    if (this.isBusy) return;
    this.isBusy = true;
    const version = this.wanted;
    this.value = await request<PdfPages>("GET", this.path).then(
      (pages) => ({ pages, version }),
      (error: Error) => ({ ...this.value, version, failure: error.message }),
    );
    this.isBusy = false;
    for (const tell of this.listeners) tell();
    if (this.wanted !== version) void this.draw();
  }
}

const drawings = new Map<string, Drawing>();

export function askForPages(path: string, version: string) {
  let drawing = drawings.get(path);
  if (!drawing) {
    drawing = new Drawing(path);
    drawings.set(path, drawing);
  }
  drawing.ask(version);
}

/** Tells `render` about new pages, and forgets them once nobody shows them any more. */
export function watchPages(path: string, render: () => void) {
  const drawing = drawings.get(path) ?? new Drawing(path);
  drawings.set(path, drawing);
  drawing.listeners.add(render);
  return () => {
    drawing.listeners.delete(render);
    // Going from one place to the next, somebody else looks at them right after.
    setTimeout(() => drawing.listeners.size || drawings.delete(path), 1_000);
  };
}

export const drawnPages = (path: string) => drawings.get(path)?.value ?? NOTHING;
