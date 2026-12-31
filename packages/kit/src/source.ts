import type { Language } from "./fields.js";

/*
 * What a template gets to know about the record an asset is about. Put together by the server, always with the same names,
 * so that a template can rely on it. Everything is there, empty if there is nothing.
 */

/** The records an asset can be about. */
export const recordTypes = [
  "company",
  "contact",
  "opportunity",
  "project",
  "task",
  "document",
  "meeting",
  "proposal",
  "invoice",
  "income",
  "expense",
  "goal",
  "idea",
  "feedback",
] as const;
export type RecordType = (typeof recordTypes)[number];

export interface InlineText {
  type: "text";
  text: string;
  styles: {
    bold?: boolean;
    italic?: boolean;
    strike?: boolean;
    underline?: boolean;
    code?: boolean;
  };
}
export type InlineContent =
  | InlineText
  | { type: "link"; href: string; content: InlineText[] }
  | { type: "mention"; props: { entity: string; id: string; title: string } };
export interface TableContent {
  type: "tableContent";
  headerRows?: number;
  rows: { cells: (InlineContent[] | { type: "tableCell"; content: InlineContent[] })[] }[];
}
/** One block of a text in unite: a paragraph, a heading, an entry of a list, a table, a picture and so on. */
export interface Block {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content?: InlineContent[] | TableContent | string | undefined;
  children: Block[];
}

export interface Party {
  name: string;
  /** Its lines, with the country at the end if it is another than the own one. */
  address: string[];
  /** A code such as AT. */
  country: string;
  vatId: string;
  email: string;
}
/** Who makes the asset: the own company, as it is in the settings. */
export interface Seller extends Party {
  taxNumber: string;
  registerNumber: string;
  registerCourt: string;
  iban: string;
  bic: string;
  phone: string;
  website: string;
  /** For `Image`. Empty if there is none. */
  logo: string;
  /** Such as #1f6feb. Empty if nobody has chosen one. */
  color: string;
}
export interface Buyer extends Party {
  person: string;
  isCompany: boolean;
}
export interface Item {
  title: string;
  description: string;
  quantity: number;
  unit: string;
  /** In cents, without tax. */
  unitPrice: number;
  taxRate: number;
  net: number;
  /** Only in a proposal: how often it is charged, and at most how many. */
  rhythm?: "monthly" | "quarterly" | "yearly" | null;
  maxQuantity?: number | null;
}
export interface Tax {
  rate: number;
  net: number;
  tax: number;
}
export interface Sums {
  /** Taken off before tax, in cents. */
  discount: number;
  discountPercent: number;
  net: number;
  taxes: Tax[];
  gross: number;
}

/** What an invoice says. All of it has to be on the page, see `missingOn`. */
export interface InvoiceContent extends Sums {
  kind: "invoice" | "advance" | "cancellation";
  /** Empty for a draft. */
  number: string;
  isDraft: boolean;
  subject: string;
  issuedOn: string;
  dueOn: string;
  servedFrom: string;
  servedUntil: string;
  reference: string;
  text: string;
  footer: string;
  buyer: Buyer;
  currency: string;
  items: Item[];
  hasTax: boolean;
  /** Why there is no tax, in the words the law wants. */
  taxNote: string;
  advances: { number: string; issuedOn: string; net: number; taxes: Tax[]; gross: number }[];
  payable: number;
  cancels: { number: string; issuedOn: string } | null;
  /** What the apps of banks read, for `QrCode`. Empty if there is nothing to pay. */
  paymentCode: string;
}

/** What a proposal says. What comes again and again is never added to what is charged once. */
export interface ProposalContent {
  number: string;
  version: string;
  isFirstVersion: boolean;
  title: string;
  day: string;
  validUntil: string;
  buyer: Buyer;
  currency: string;
  groups: ({ rhythm: "once" | "monthly" | "quarterly" | "yearly"; items: Item[] } & Sums)[];
  hasTax: boolean;
  taxNote: string;
}

export interface PersonInfo {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
}
export interface TaskInfo {
  title: string;
  isDone: boolean;
  status: string;
  dueOn: string;
  assignee: string;
}
export interface RelatedInfo {
  id: string;
  type: string;
  title: string;
}

export interface RecordInfo {
  id: string;
  type: RecordType;
  title: string;
  /**
   * Its own fields, by the names they have in unite, such as `dueOn` or `status`. Days are written as 2026-01-31, amounts are
   * in cents, and what is empty is null or "". Links to other records are not in it: see `company`, `people` and so on.
   */
  fields: Record<string, unknown>;
  /** Its text. For a meeting, that is its result. */
  text: Block[];
  /** Only for a meeting. */
  preparation: Block[];
  notes: Block[];
  /** The address of its page in unite. */
  url: string;
  company: (Party & { id: string; website: string }) | null;
  contact: (PersonInfo & Party) | null;
  /** Attendees of a meeting, contacts of a company or an opportunity. */
  people: PersonInfo[];
  /** The tasks that belong to it, in their order. */
  tasks: TaskInfo[];
  /** What else it is connected with. */
  related: RelatedInfo[];
  invoice: InvoiceContent | null;
  proposal: ProposalContent | null;
}

/** What every template can use, whatever it is about. */
export interface Context {
  /** The own company. */
  own: Seller;
  language: Language;
  /** Null if the asset is about nothing in particular, or is only a preview. */
  record: RecordInfo | null;
}
