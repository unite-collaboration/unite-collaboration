import type { Focus } from "@unite/contracts";
import type { SyncClient } from "@unite/sync";
import { Awareness } from "y-protocols/awareness";
import {
  createAbsolutePositionFromRelativePosition,
  createRelativePositionFromJSON,
  type Doc,
} from "yjs";
import { nameAtCursor, toneOf } from "@/components/presence";
import { colorOf } from "@/lib/faces";

/** Moving the cursor should not send a message per pixel. */
const SEND_MS = 80;
/** Whoever only uses a menu or a button of the editor is still at the same place in the text. */
const LEAVE_MS = 1_500;

/**
 * Connects the editor's cursors with the presence everyone already has, so that there is one answer
 * to who is where. People and agents show up in the same way. `field` is what this text is called.
 */
export function connectAwareness(client: SyncClient, doc: Doc, entityId: string, field: string) {
  const awareness = new Awareness(doc);
  const numbers = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = () => {
    timer = undefined;
    const cursor = awareness.getLocalState()?.cursor;
    // They are at a field or at another record by now, and that has been said already.
    const own = client.ownFocus;
    if (!cursor && (own?.entityId !== entityId || own.field !== field)) return;
    client.setFocus(
      cursor
        ? {
            entityId,
            field,
            activity: "editing",
            // The editor hands over class instances. Others get plain data.
            cursor: JSON.parse(JSON.stringify(cursor)),
          }
        : { entityId, field: null, activity: "viewing" },
    );
  };

  /**
   * A cursor is told right away, and what was written before it a moment later. Until that is here, it
   * points at something nobody knows yet, and the editor would show nothing at all.
   */
  const isKnown = ({ anchor, head }: NonNullable<Focus["cursor"]>) =>
    [anchor, head].every((position) =>
      createAbsolutePositionFromRelativePosition(createRelativePositionFromJSON(position), doc),
    );

  const show = () => {
    const states = awareness.getStates();
    const present = new Map<number, object>();
    for (const { sessionId, actorId, focus } of client.presence) {
      if (focus?.entityId !== entityId || focus.field !== field || !focus.cursor) continue;
      if (actorId === client.actorId) continue;
      const number = numbers.get(sessionId) ?? -1 - numbers.size;
      numbers.set(sessionId, number);
      const before = states.get(number)?.cursor as Focus["cursor"];
      // It stays where it was until then.
      const cursor = isKnown(focus.cursor) ? focus.cursor : before;
      if (!cursor) continue;
      const name = nameAtCursor(client.actors, actorId);
      present.set(number, { user: { name, color: colorOf(client.actors, actorId) }, cursor });
    }
    const changes = { added: [] as number[], updated: [] as number[], removed: [] as number[] };
    for (const number of numbers.values()) {
      const [before, after] = [states.get(number), present.get(number)];
      if (JSON.stringify(before) === JSON.stringify(after)) continue;
      if (!after) {
        states.delete(number);
        changes.removed.push(number);
      } else {
        states.set(number, after);
        changes[before ? "updated" : "added"].push(number);
      }
    }
    if (changes.added.length + changes.updated.length + changes.removed.length) {
      awareness.emit("change", [changes, "remote"]);
    }
  };

  let sent = "null";
  let isLeaving = false;
  awareness.on("change", (_changes: unknown, origin: unknown) => {
    const cursor = JSON.stringify(awareness.getLocalState()?.cursor ?? null);
    if (origin !== "local" || cursor === sent) return;
    sent = cursor;
    if (cursor === "null") {
      clearTimeout(timer);
      timer = setTimeout(send, LEAVE_MS);
      isLeaving = true;
      return;
    }
    if (isLeaving) clearTimeout(timer);
    if (isLeaving || !timer) timer = setTimeout(send, SEND_MS);
    isLeaving = false;
  });
  const unsubscribe = client.watch("presence", show);
  // Before the editor draws the new text, so that text and cursor move together.
  doc.on("beforeObserverCalls", show);
  show();

  return {
    awareness,
    disconnect() {
      clearTimeout(timer);
      unsubscribe();
      doc.off("beforeObserverCalls", show);
      awareness.destroy();
    },
  };
}

/** The cursor of somebody else, with their name on their colour. It is always there: in a text, a face would be too small to tell people apart. */
export function drawCursor({ name, color }: { name: string; color: string }): HTMLElement {
  const cursor = document.createElement("span");
  cursor.className = "person-cursor";
  cursor.style.setProperty("--person", toneOf(color));
  const line = document.createElement("span");
  line.className = "person-cursor-line";
  line.contentEditable = "false";
  const label = document.createElement("span");
  label.className = "person-here person-cursor-name";
  label.textContent = name;
  line.append(label);
  // Without letters around it, browsers put their own cursor in the wrong place.
  cursor.append("\u2060", line, "\u2060");
  return cursor;
}
