import "fake-indexeddb/auto";
import { SyncClient } from "@unite/sync";
import { remember } from "@/lib/session";
import { startColleagues } from "./colleagues";
import { DemoServer } from "./server";
import { actors, jonas, makeWorkspace, nora, robin } from "./workspace";

const { entities, landmarks } = makeWorkspace();
const server = new DemoServer(actors, entities);

/** The components ask who is looking. It is a name and no access to anything. */
remember(robin);

/** Its copy is in memory only, thanks to `fake-indexeddb`: nothing stays on the device of a visitor. */
async function open(actorId: string) {
  const { setOnline, ...connection } = server.connect(actorId);
  const client = await SyncClient.open({ url: location.origin, actorId, ...connection });
  await new Promise<void>((resolve) => {
    // Nobody should see it connecting.
    const check = () => client.loading || client.status !== "online" || resolve();
    client.watch("status", check);
    check();
  });
  return { client, setOnline };
}

/** All parts of this page show the same workspace, so what changes in one changes in the others. */
export const workspace = open(robin.id).then(({ client }) => {
  void startColleagues(server, landmarks);
  return { client, landmarks };
});

/** Two more devices, whose connection can be cut. */
export const openDevices = () => Promise.all([open(jonas.id), open(nora.id)]);
