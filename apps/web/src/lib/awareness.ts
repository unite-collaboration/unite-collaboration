import type { SyncClient } from "@unite/sync";
import { Awareness } from "y-protocols/awareness";
import type { Doc } from "yjs";
import { colorOf } from "@/components/presence";

/** Moving the cursor should not send a message per pixel. */
const SEND_MS = 80;

/**
 * Connects the editor's cursors with the presence everyone already has, so that there is one answer
 * to who is where. People and agents show up in the same way.
 */
export function connectAwareness(client: SyncClient, doc: Doc, entityId: string) {
  const awareness = new Awareness(doc);
  const numbers = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = () => {
    timer = undefined;
    const cursor = awareness.getLocalState()?.cursor;
    client.setFocus(
      cursor
        ? {
            entityId,
            field: "body",
            activity: "editing",
            // The editor hands over class instances. Others get plain data.
            cursor: JSON.parse(JSON.stringify(cursor)),
          }
        : { entityId, field: null, activity: "viewing" },
    );
  };

  const show = () => {
    const present = new Map<number, object>();
    for (const { sessionId, actorId, focus } of client.presence) {
      if (focus?.entityId !== entityId || !focus.cursor) continue;
      const number = numbers.get(sessionId) ?? -1 - numbers.size;
      numbers.set(sessionId, number);
      const name = client.actors.find(({ id }) => id === actorId)?.name ?? "";
      present.set(number, {
        user: { name, color: colorOf(client.actors, actorId) },
        cursor: focus.cursor,
      });
    }
    const states = awareness.getStates();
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
  awareness.on("change", (_changes: unknown, origin: unknown) => {
    const cursor = JSON.stringify(awareness.getLocalState()?.cursor ?? null);
    if (origin !== "local" || cursor === sent) return;
    sent = cursor;
    timer ??= setTimeout(send, SEND_MS);
  });
  const unsubscribe = client.subscribe(show);
  show();

  return {
    awareness,
    disconnect() {
      clearTimeout(timer);
      unsubscribe();
      awareness.destroy();
    },
  };
}
