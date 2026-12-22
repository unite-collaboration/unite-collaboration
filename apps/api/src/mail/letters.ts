import { linkPages } from "@unite/contracts";
import { pageUrl, publicUrl } from "../public-url.js";

/** Plain text only: it cannot hide where a link leads. */
export interface Letter {
  subject: string;
  text: string;
}

const letter = (subject: string, ...paragraphs: string[]): Letter => ({
  subject,
  text: `${paragraphs.join("\n\n")}\n\n--\nunite, ${publicUrl().origin}\n`,
});

const NOT_YOU =
  'If this was not you, somebody else may get into your account. Choose "I cannot sign in" on the sign-in page: that replaces everything you sign in with, and signs out all your devices.';

export const linkTo = (page: keyof typeof linkPages, token: string) =>
  pageUrl(linkPages[page], token);

export const letters = {
  invitation: (name: string, invitedBy: string | undefined, token: string) =>
    letter(
      invitedBy ? `${invitedBy} invites you to unite` : "You are invited to unite",
      `Hello ${name},`,
      `${invitedBy ?? "Whoever runs this server"} invites you to work together in unite. Join here:`,
      linkTo("invitation", token),
      "The link works once, for 7 days. If you do not know what this is about, ignore this email.",
    ),
  resetPassword: (name: string, token: string) =>
    letter(
      "Get back into unite",
      `Hello ${name},`,
      "Choose a new passkey or password for unite here:",
      linkTo("resetPassword", token),
      "The link works once, for one hour. After that, your old password and passkeys no longer work, and you are signed out everywhere. If you did not ask for it, ignore this email. Then everything stays as it is.",
    ),
  startedOver: (name: string) =>
    letter(
      "You have a new way to sign in",
      `Hello ${name},`,
      "You have just chosen a new passkey or password for unite. What you signed in with before no longer works.",
      NOT_YOU,
    ),
  passkeyAdded: (name: string) =>
    letter(
      "A passkey was added",
      `Hello ${name},`,
      "You can now sign in to unite with another passkey.",
      NOT_YOU,
    ),
  passkeyRemoved: (name: string) =>
    letter(
      "A passkey was removed",
      `Hello ${name},`,
      "One of your passkeys for unite no longer works.",
      NOT_YOU,
    ),
  passwordRemoved: (name: string) =>
    letter(
      "Your password was removed",
      `Hello ${name},`,
      "From now on you sign in to unite with a passkey only. Your password no longer works.",
      NOT_YOU,
    ),
  confirmPassword: (name: string, token: string) =>
    letter(
      "Confirm your new password",
      `Hello ${name},`,
      "You chose a new password for unite. It counts once you confirm it, and signs you out on your other devices:",
      linkTo("confirmPassword", token),
      "The link works once, for 24 hours.",
      NOT_YOU,
    ),
  confirmEmail: (name: string, token: string) =>
    letter(
      "Confirm your new email address",
      `Hello ${name},`,
      "Confirm that you want to sign in to unite with this address from now on:",
      linkTo("confirmEmail", token),
      "The link works once, for 24 hours. If you did not ask for it, ignore this email.",
    ),
  emailChangeAsked: (name: string, email: string) =>
    letter(
      "Your email address is about to change",
      `Hello ${name},`,
      `Somebody who is signed in as you wants to use ${email} for unite. It counts once it is confirmed there.`,
      NOT_YOU,
    ),
  emailChanged: (name: string, email: string) =>
    letter(
      "Your email address was changed",
      `Hello ${name},`,
      `You now sign in to unite with ${email}. This address no longer works.`,
      "If this was not you, tell whoever runs this server right away. They can set it back.",
    ),
  /** Emails can be read on the way, so what somebody wrote stays in unite. */
  news: (name: string, news: { id: string; title: string; subject: string }[], more: number) =>
    letter(
      news.length === 1 && news[0]
        ? `${news[0].title}: ${news[0].subject}`
        : `${news.length + more} new entries in your inbox`,
      `Hello ${name},`,
      "This has been waiting in your inbox for a while:",
      ...news.map(({ id, title, subject }) => `${title}: ${subject}\n${pageUrl("inbox", id)}`),
      ...(more ? [`And ${more} more: ${pageUrl("inbox")}`] : []),
      "You can turn off these emails in the settings.",
    ),
  passwordChanged: (name: string) =>
    letter(
      "Your password was changed",
      `Hello ${name},`,
      "Your password for unite was changed just now.",
      NOT_YOU,
    ),
};
