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
  'If this was not you, somebody may know your password. Set a new one with "Forgot password" on the sign-in page, and look at your devices in your profile.';

export const linkTo = (page: keyof typeof linkPages, token: string) =>
  pageUrl(linkPages[page], token);

export const letters = {
  invitation: (name: string, invitedBy: string | undefined, token: string) =>
    letter(
      invitedBy ? `${invitedBy} invites you to unite` : "You are invited to unite",
      `Hello ${name},`,
      `${invitedBy ?? "Whoever runs this server"} invites you to work together in unite. Choose a password to join:`,
      linkTo("invitation", token),
      "The link works once, for 7 days. If you do not know what this is about, ignore this email.",
    ),
  resetPassword: (name: string, token: string) =>
    letter(
      "Set a new password",
      `Hello ${name},`,
      "Set a new password for unite here:",
      linkTo("resetPassword", token),
      "The link works once, for one hour. If you did not ask for it, ignore this email. Your password stays as it is.",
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
      "You can turn off these emails in your profile.",
    ),
  passwordChanged: (name: string) =>
    letter(
      "Your password was changed",
      `Hello ${name},`,
      "Your password for unite was changed just now.",
      NOT_YOU,
    ),
};
