import type { Account, AccountSettings, DeviceSession } from "@unite/contracts";
import { request } from "./api";

export const accountApi = {
  get: async () => (await request<{ account: Account | null }>("GET", "account")).account,
  change: (settings: AccountSettings) => request("PATCH", "account", settings),
  sessions: () => request<DeviceSession[]>("GET", "account/sessions"),
  revoke: (id: string) => request("DELETE", `account/sessions/${id}`),
  revokeOthers: () => request("DELETE", "account/sessions"),
};
