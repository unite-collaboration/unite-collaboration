import { expect, it, vi } from "vitest";
import { Device, startWorkspace } from "./workspace.js";

it("sends large offline work in requests small enough for common proxies", async () => {
  const workspace = await startWorkspace();
  const device = await Device.start(workspace.url, await workspace.addMember("human", "Anna"));
  device.goOffline();
  for (let index = 0; index < 30; index++) {
    const notes = "ü".repeat(100_000);
    await device.client.create("task", { title: `Long ${index}`, notes });
  }
  device.goOnline();
  await vi.waitFor(() => expect(device.client.pendingCount).toBe(0), 15_000);

  const { rows } = await workspace.sql.query("select count(*)::int as tasks from task");
  expect(rows).toEqual([{ tasks: 30 }]);
  expect(device.largestRequest).toBeGreaterThan(500_000);
  expect(device.largestRequest).toBeLessThan(1_000_000);

  device.crash();
  await workspace.stop();
});
