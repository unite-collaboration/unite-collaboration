import type { Account, AccountSettings, Actor, DeviceSession, Members } from "@unite/contracts";
import { request } from "./api";
import { remember } from "./session";

export const accountApi = {
  get: async () => (await request<{ account: Account | null }>("GET", "account")).account,
  change: async (settings: AccountSettings) => {
    await request("PATCH", "account", settings);
    if (settings.name) remember(await request<Actor>("GET", "session"));
  },
  members: () => request<Members>("GET", "account/members"),
  sessions: () => request<DeviceSession[]>("GET", "account/sessions"),
  revoke: (id: string) => request("DELETE", `account/sessions/${id}`),
  revokeOthers: () => request("DELETE", "account/sessions"),
};
