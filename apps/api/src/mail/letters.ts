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

export const letters = {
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
};
