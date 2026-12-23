import { connect } from "node:net";
import { expect, it } from "vitest";
import { startWorkspace } from "./workspace.js";

it("stops soon, also if somebody holds a connection open and says nothing", async () => {
  const workspace = await startWorkspace();
  const { hostname, port } = new URL(workspace.url);
  const socket = connect(Number(port), hostname);
  // On a Mac, the server hanging up arrives as an error.
  socket.on("error", () => {});
  await new Promise((done) => socket.once("connect", done));
  const closed = new Promise((done) => socket.once("close", done));
  const started = performance.now();
  await workspace.stop();
  expect(performance.now() - started).toBeLessThan(9_000);
  await closed;
});
