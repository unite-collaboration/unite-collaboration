import type {
  AcceptInvitation,
  Account,
  AccountSettings,
  Actor,
  DeviceSession,
  Invitation,
  InvitationDetails,
  InvitationSent,
  Invite,
  NewWayIn,
  Proof,
} from "@unite/contracts";
import { request } from "./api";
import { remember } from "./session";

export const accountApi = {
  get: async () => (await request<{ account: Account | null }>("GET", "account")).account,
  change: async (settings: AccountSettings) => {
    await request("PATCH", "account", settings);
    if (settings.name) remember(await request<Actor>("GET", "session"));
  },
  changePassword: (proof: Proof, newPassword: string) =>
    request("POST", "account/password", { proof, newPassword }),
  confirmPassword: (token: string) => request("POST", "account/password/confirm", { token }),
  removePassword: (proof: Proof) => request("POST", "account/password/remove", { proof }),
  forgotPassword: (email: string) => request("POST", "account/password/forgot", { email }),
  startOver: (token: string, wayIn: NewWayIn) =>
    request("POST", "account/password/reset", { token, ...wayIn }),
  changeEmail: (proof: Proof, email: string) => request("POST", "account/email", { proof, email }),
  cancelEmail: () => request("DELETE", "account/email"),
  confirmEmail: (token: string) => request("POST", "account/email/confirm", { token }),
  sessions: () => request<DeviceSession[]>("GET", "account/sessions"),
  revoke: (id: string) => request("DELETE", `account/sessions/${id}`),
  revokeOthers: () => request("DELETE", "account/sessions"),
  invitations: () => request<Invitation[]>("GET", "invitations"),
  invite: (input: Invite) => request<InvitationSent>("POST", "invitations", input),
  sendAgain: (id: string) => request<InvitationSent>("POST", `invitations/${id}/send`),
  withdraw: (id: string) => request("DELETE", `invitations/${id}`),
  openInvitation: (token: string) =>
    request<InvitationDetails>("POST", "invitations/open", { token }),
  join: async (input: AcceptInvitation) =>
    remember(await request<Actor>("POST", "session/invited", input)),
};
