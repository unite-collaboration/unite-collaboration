import type { Language } from "@unite/contracts";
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

const texts = {
  en: {
    many: (count: number) => `${count} new entries in your inbox`,
    hello: (name: string) => `Hello ${name},`,
    waiting: "This has been waiting in your inbox for a while:",
    more: (count: number, url: string) => `And ${count} more: ${url}`,
    turnOff: "You can turn off these emails in the settings.",
  },
  de: {
    many: (count: number) => `${count} neue Einträge in deinem Eingang`,
    hello: (name: string) => `Hallo ${name},`,
    waiting: "Das wartet schon eine Weile in deinem Eingang:",
    more: (count: number, url: string) => `Und ${count} weitere: ${url}`,
    turnOff: "Diese E-Mails kannst du in den Einstellungen abschalten.",
  },
} satisfies Record<Language, unknown>;

export const letters = (language: Language) => ({
  /** Emails can be read on the way, so what somebody wrote stays in unite. */
  news: (name: string, news: { id: string; title: string; subject: string }[], more: number) => {
    const { many, hello, waiting, more: andMore, turnOff } = texts[language];
    return letter(
      news.length === 1 && news[0]
        ? `${news[0].title}: ${news[0].subject}`
        : many(news.length + more),
      hello(name),
      waiting,
      ...news.map(({ id, title, subject }) => `${title}: ${subject}\n${pageUrl("inbox", id)}`),
      ...(more ? [andMore(more, pageUrl("inbox"))] : []),
      turnOff,
    );
  },
});
