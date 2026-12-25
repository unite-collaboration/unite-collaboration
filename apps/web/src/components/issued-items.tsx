import type { IssuedInvoice } from "@unite/contracts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMoney } from "@/hooks/use-settings";
import { dateOfDay } from "@/lib/fields";
import type { Invoice } from "@/lib/finances";
import { locale, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Section } from "./section";
import { Sums } from "./sums";
import { TableFrame } from "./table-frame";

/** What the customer has, word by word. Nothing of it changes, also if the company moves or a price goes up. */
export function IssuedItems({ invoice, issued }: { invoice: Invoice; issued: IssuedInvoice }) {
  const money = useMoney();
  const { buyer, items, advances } = issued;
  const hasTax = invoice.data.taxCase === "standard";
  const head = "text-right text-muted-foreground @max-lg:hidden";
  return (
    <>
      <Section title={t("Recipient")}>
        <address className="not-italic">
          <span className="font-medium">{buyer.name}</span>
          {buyer.person && <span className="block">{buyer.person}</span>}
          <span className="block whitespace-pre-line text-muted-foreground">{buyer.address}</span>
          {buyer.vatId && <span className="block text-muted-foreground">{buyer.vatId}</span>}
        </address>
      </Section>
      <Section
        title={t("Line items")}
        note={t("Invoice {number} of {day}", {
          number: invoice.data.number ?? "",
          day: dateOfDay(invoice.data.issuedOn ?? ""),
        })}
      >
        <div className="@container">
          <TableFrame>
            <Table>
              <TableHeader className="@max-lg:sr-only">
                <TableRow>
                  <TableHead className="text-muted-foreground">{t("Title")}</TableHead>
                  <TableHead className={head}>{t("Quantity")}</TableHead>
                  <TableHead className={head}>{t("Unit price")}</TableHead>
                  {hasTax && <TableHead className={head}>{t("VAT")}</TableHead>}
                  <TableHead className="text-right text-muted-foreground">{t("Amount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="tabular-nums">
                {items.map((item, index) => {
                  const quantity = `${item.quantity.toLocaleString(locale)} ${item.unit}`.trim();
                  return (
                    // Nothing moves here, so the place says which one it is.
                    <TableRow key={`${index} ${item.title}`}>
                      <TableCell className="whitespace-normal align-top">
                        <span className="wrap-anywhere font-medium">{item.title}</span>
                        <span className="block text-muted-foreground @lg:hidden">
                          {quantity} × {money(item.unitPrice)}
                        </span>
                        {item.description && (
                          <span className="block whitespace-pre-line text-muted-foreground">
                            {item.description}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className={cn("text-right align-top", "@max-lg:hidden")}>
                        {quantity}
                      </TableCell>
                      <TableCell className="text-right align-top @max-lg:hidden">
                        {money(item.unitPrice)}
                      </TableCell>
                      {hasTax && (
                        <TableCell className="text-right align-top @max-lg:hidden">
                          {item.taxRate}%
                        </TableCell>
                      )}
                      <TableCell className="text-right align-top">{money(item.net)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableFrame>
        </div>
      </Section>
      <Sums total={issued} advances={advances} hasTax={hasTax} />
    </>
  );
}
