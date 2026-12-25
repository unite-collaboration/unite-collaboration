import {
  type Advance,
  advancesFor,
  type Buyer,
  buyerOf,
  comparePositions,
  type Gap,
  gapsOf,
  type InvoiceTotal,
  settingsDefaults,
  totalOfInvoice,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { Invoice } from "@/lib/finances";
import { useEntity, useList } from "./use-sync";

export interface InvoiceParts {
  items: LocalEntity<"line_item">[];
  settings: LocalEntity<"settings"> | undefined;
  company: LocalEntity<"company"> | undefined;
  contact: LocalEntity<"contact"> | undefined;
  buyer: Buyer | undefined;
  total: InvoiceTotal;
  /** What was charged before and is deducted here. */
  advances: Advance[];
  /** What the law wants on it and is not there yet. */
  gaps: Gap[];
  /** Advances for this one that nobody has issued yet. */
  waiting: Invoice[];
}

/** Everything an invoice consists of besides its own fields, the way it is right now. */
export function useInvoice({ id, data }: Invoice): InvoiceParts {
  const [settings] = useList("settings");
  const company = useEntity(data.companyId, "company");
  const contact = useEntity(data.contactId, "contact");
  const invoices = useList("invoice");
  const items = useList("line_item")
    .filter((item) => item.data.invoiceId === id)
    .sort(comparePositions);
  const advances = data.issued?.advances ?? advancesFor(id, invoices);
  const content = items.map((item) => item.data);
  const parts = {
    invoice: data,
    items: content,
    settings: settings?.data ?? settingsDefaults,
    buyer: buyerOf(company?.data, contact?.data),
    advances,
  };
  return {
    items,
    settings,
    company,
    contact,
    buyer: parts.buyer,
    advances,
    total: totalOfInvoice(content, data, advances),
    gaps: data.status === "draft" ? gapsOf(parts) : [],
    waiting: invoices.filter((each) => each.data.finalId === id && each.data.status === "draft"),
  };
}
