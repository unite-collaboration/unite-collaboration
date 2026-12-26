import { z } from "zod";
import { googleAddresses } from "../accounts/google.service.js";

/*
 * Reads emails and appointments at Google, and only those with certain addresses. Nothing here writes anything
 * down. See https://developers.google.com/workspace/gmail/api and https://developers.google.com/workspace/calendar/api.
 */

const TIMEOUT_MS = 10_000;
const MAX_MAILS = 10;
const DAYS_BACK = 90;
const DAYS_AHEAD = 90;
/** Whoever wants to keep something back gives it one of these labels. */
const HIDDEN_LABELS = ["private", "privat"];

export interface FoundMail {
  id: string;
  threadId: string;
  /** The same in every mailbox it is in. */
  messageId: string;
  at: string;
  subject: string;
  preview: string;
  isFromCustomer: boolean;
  address: string;
}

export interface FoundEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  isAllDay: boolean;
  isPrivate: boolean;
  addresses: string[];
  href: string | null;
}

async function read<T>(schema: z.ZodType<T>, url: string, query: string[][], accessToken: string) {
  const response = await fetch(`${url}?${new URLSearchParams(query)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Google answered with ${response.status}`);
  }
  return schema.parse(await response.json());
}

const listSchema = z.object({ messages: z.array(z.object({ id: z.string() })).default([]) });
const mailSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  snippet: z.string().default(""),
  internalDate: z.coerce.number(),
  payload: z.object({
    headers: z.array(z.object({ name: z.string(), value: z.string() })).default([]),
  }),
});

/** Emails from or to one of these addresses, the latest first. `addresses` have to be real ones: they go into a search. */
export async function findMails(accessToken: string, addresses: string[]): Promise<FoundMail[]> {
  const url = `${googleAddresses().mail}gmail/v1/users/me/messages`;
  const who = addresses.flatMap((each) => ["from", "to", "cc"].map((way) => `${way}:${each}`));
  const hidden = HIDDEN_LABELS.map((label) => `-label:${label}`);
  const q = [`{${who.join(" ")}}`, "-in:drafts", "-in:chats", ...hidden].join(" ");
  const { messages } = await read(
    listSchema,
    url,
    [
      ["q", q],
      ["maxResults", String(MAX_MAILS)],
    ],
    accessToken,
  );
  const headers = ["From", "To", "Cc", "Subject", "Message-ID"];
  const mails = await Promise.all(
    messages.map(({ id }) =>
      read(
        mailSchema,
        `${url}/${encodeURIComponent(id)}`,
        [["format", "metadata"], ...headers.map((name) => ["metadataHeaders", name])],
        accessToken,
      ),
    ),
  );
  return mails.flatMap(({ id, threadId, snippet, internalDate, payload }) => {
    const header = (name: string) =>
      payload.headers.find((each) => each.name.toLowerCase() === name)?.value ?? "";
    const from = addressesIn(header("from"));
    const all = [...from, ...addressesIn(header("to")), ...addressesIn(header("cc"))];
    // The search of Google also finds what only looks like it.
    const address = all.find((each) => addresses.includes(each));
    if (!address) return [];
    return {
      id,
      threadId,
      messageId: header("message-id") || id,
      at: new Date(internalDate).toISOString(),
      subject: header("subject").trim(),
      preview: plain(snippet),
      isFromCustomer: from.includes(address),
      address,
    };
  });
}

const timeSchema = z.object({ dateTime: z.string().optional(), date: z.string().optional() });
const eventsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        iCalUID: z.string().optional(),
        summary: z.string().default(""),
        status: z.string().optional(),
        visibility: z.string().optional(),
        htmlLink: z.string().optional(),
        start: timeSchema.optional(),
        end: timeSchema.optional(),
        attendees: z.array(z.object({ email: z.string().optional() })).default([]),
      }),
    )
    .default([]),
});

/** All appointments with somebody else, from the last months and the next. Which of them matter is decided by `addresses`. */
export async function findEvents(accessToken: string, now = Date.now()): Promise<FoundEvent[]> {
  const moment = (days: number) => new Date(now + days * 86_400_000).toISOString();
  const { items } = await read(
    eventsSchema,
    `${googleAddresses().calendar}calendar/v3/calendars/primary/events`,
    [
      ["singleEvents", "true"],
      ["orderBy", "startTime"],
      ["timeMin", moment(-DAYS_BACK)],
      ["timeMax", moment(DAYS_AHEAD)],
      ["maxResults", "2500"],
      ["fields", "items(id,iCalUID,summary,status,visibility,htmlLink,start,end,attendees(email))"],
    ],
    accessToken,
  );
  return items.flatMap((item) => {
    const start = item.start?.dateTime ?? item.start?.date;
    const addresses = item.attendees.flatMap(({ email }) => email?.toLowerCase() ?? []);
    if (!start || item.status === "cancelled" || !addresses.length) return [];
    const isAllDay = !item.start?.dateTime;
    const end = item.end?.dateTime ?? item.end?.date ?? start;
    return {
      // One that comes again has the same id each time.
      id: `${item.iCalUID ?? item.id} ${isAllDay ? start : Date.parse(start)}`,
      title: item.summary.trim(),
      startsAt: isAllDay ? start : new Date(start).toISOString(),
      endsAt: new Date(end).toISOString(),
      isAllDay,
      isPrivate: item.visibility === "private" || item.visibility === "confidential",
      addresses,
      href: item.htmlLink?.startsWith("https://") ? item.htmlLink : null,
    };
  });
}

/** The addresses in a header such as `"Berg, Anna" <anna@example.org>, ben@example.org`. */
export const addressesIn = (header: string) =>
  header
    .replace(/"(?:\\.|[^"\\])*"/g, "")
    .split(",")
    .map((part) => (/<([^<>]*)>/.exec(part)?.[1] ?? part).trim().toLowerCase())
    .filter((address) => address.includes("@"));

const SIGNS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
/** Google writes the beginning of an email as HTML. */
const plain = (text: string) =>
  text
    .replace(/&(amp|lt|gt|quot|#39);/g, (sign, name: string) => SIGNS[name] ?? sign)
    // Invisible signs with which newsletters fill it up.
    .replace(/[\u034f\u200b-\u200f\u2060\ufeff\u00ad]/g, "")
    .replace(/\s+/g, " ")
    .trim();
