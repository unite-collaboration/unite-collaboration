import "fake-indexeddb/auto";
import type { Actor } from "@unite/contracts";
import { SyncClient } from "@unite/sync";
import { hrefOf } from "@/lib/links";
import { remember } from "@/lib/session";
import { startColleagues } from "./colleagues";
import { type Connection, DemoServer } from "./server";
import { actors, makeWorkspace, robin } from "./workspace";

export const { entities, texts, landmarks } = makeWorkspace();
const server = new DemoServer(actors, entities, texts);

/** The components ask a server for a few things themselves. Nothing of that leaves the page. */
const elsewhere = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { origin, pathname } = new URL(input instanceof Request ? input.url : input, location.href);
  if (origin !== location.origin || !pathname.startsWith("/api/")) return elsewhere(input, init);
  const answer = await server.answer(init?.method ?? "GET", pathname);
  if (answer !== undefined) return Response.json(answer);
  return Response.json({ message: "This needs a server, and here is none." }, { status: 404 });
};

/** Leads to one of the records the website speaks about. Their ids are nobody's business. */
export function pageOf(landmark: string | null): string | undefined {
  const id = landmark && landmarks[landmark as keyof typeof landmarks];
  const entity = entities.find((each) => each.id === id);
  return entity && hrefOf(entity);
}

/** The components ask who is looking. It is a name and no access to anything. */
remember(robin);

/** What is between a device and the server, and can be cut. */
export class Line {
  isUp = true;
  private readonly waiting = new Set<() => void>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  set(isUp: boolean) {
    this.isUp = isUp;
    for (const close of this.waiting) close();
    this.waiting.clear();
    for (const listener of this.listeners) listener();
  }

  over({ fetch, openSocket }: Connection): Connection {
    return {
      fetch: async (input, init) => {
        if (!this.isUp) throw new TypeError("There is no connection");
        return fetch(input, init);
      },
      openSocket: () => {
        const socket = this.isUp ? openSocket("") : silentSocket();
        // Whatever it is, it ends when something changes, and the client tries again at once.
        this.waiting.add(() => socket.close());
        return socket;
      },
    };
  }
}

/** Finds nobody, and says nothing. */
function silentSocket() {
  const socket = {
    onclose: null as ((event: { code: number }) => void) | null,
    send: () => {},
    close: () => socket.onclose?.({ code: 1006 }),
  };
  return socket as unknown as WebSocket;
}

/** Another device, with a copy of its own and a connection that can be cut. */
export async function openDevice(actor: Actor, name: string) {
  const line = new Line();
  const client = await SyncClient.open({
    url: `${location.origin}/${name}`,
    actorId: actor.id,
    ...line.over(server.connect(actor.id)),
  });
  await untilOnline(client);
  line.subscribe(client.requestSync);
  return { client, line };
}

/** Its copy is in memory only, thanks to `fake-indexeddb`: nothing stays on the device of a visitor. */
async function open() {
  const client = await SyncClient.open({
    url: location.origin,
    actorId: robin.id,
    ...server.connect(robin.id),
  });
  await untilOnline(client);
  return client;
}

/** Nobody should see it connecting. */
const untilOnline = (client: SyncClient) =>
  new Promise<void>((resolve) => {
    const check = () => client.loading || client.status !== "online" || resolve();
    client.watch("status", check);
    check();
  });

/** All parts of this page show the same workspace, so what changes in one changes in the others. */
export const workspace = open().then((client) => {
  void startColleagues(server, landmarks);
  return { client, landmarks };
});
