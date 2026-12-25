import type { Account, AccountSettings, DeviceSession, Joining, Photo } from "@unite/contracts";
import { request } from "./api";

export const accountApi = {
  get: async () => (await request<{ account: Account | null }>("GET", "account")).account,
  change: (settings: AccountSettings) => request("PATCH", "account", settings),
  /** Deletes the account for good. What they made stays. */
  remove: () => request("DELETE", "account"),
  setPhoto: (photo: Photo) => request("PUT", "account/photo", photo),
  removePhoto: () => request("DELETE", "account/photo"),
  joining: () => request<Joining>("GET", "account/joining"),
  sessions: () => request<DeviceSession[]>("GET", "account/sessions"),
  revoke: (id: string) => request("DELETE", `account/sessions/${id}`),
  revokeOthers: () => request("DELETE", "account/sessions"),
};
