import { openOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemTitle } from "@/components/ui/item";
import { useInvoice } from "@/hooks/use-invoice";
import { useMoney } from "@/hooks/use-settings";
import { useClient } from "@/hooks/use-sync";
import { today } from "@/hooks/use-today";
import { dateOfDay, fieldOf, fromInput } from "@/lib/fields";
import type { Invoice } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { InvoiceStep } from "./invoice-step";
import { IssuedItems } from "./issued-items";
import { LineItems } from "./line-items";
import { Panel, PanelClose, PanelContent, PanelFooter, PanelHeader, PanelTitle } from "./panel";
import { LongField } from "./record-fields";
import { Section } from "./section";
import { Sums } from "./sums";

/** What it is for, what it adds up to, and what has been paid. Once it is issued, only the last can change. */
export function InvoiceContent({ invoice }: { invoice: Invoice }) {
  const { data } = invoice;
  const { total, advances } = useInvoice(invoice);
  if (data.issued) {
    return (
      <>
        <InvoiceStep invoice={invoice} />
        {data.issued && <IssuedItems invoice={invoice} issued={data.issued} />}
        {data.kind !== "cancellation" && <Payments invoice={invoice} />}
      </>
    );
  }
  return (
    <>
      <InvoiceStep invoice={invoice} />
      <LongField
        entity={invoice as LocalEntity}
        name="text"
        placeholder={t("A few words before the items, if you like")}
      />
      <LineItems owner={invoice as LocalEntity} />
      {total.sum !== 0 && (
        <Sums total={total} advances={advances} hasTax={data.taxCase === "standard"} />
      )}
    </>
  );
}

/** What has arrived for it. Usually once, and sometimes in parts. */
function Payments({ invoice }: { invoice: Invoice }) {
  const client = useClient();
  const money = useMoney();
  const [isAdding, setIsAdding] = useState(false);
  const { payments, status } = invoice.data;
  const open = openOf(invoice.data);
  if (!payments.length && status !== "issued") return null;
  return (
    <Section
      title={t("Payments")}
      action={
        status === "issued" && (
          <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            {t("Enter payment")}
          </Button>
        )
      }
    >
      {payments.length === 0 && (
        <p className="text-muted-foreground">{t("Nothing has arrived yet.")}</p>
      )}
      <ul className="flex flex-col empty:hidden">
        {payments.map(({ on, amount }, index) => (
          <li key={`${on} ${amount} ${index}`} className="border-b last:border-b-0">
            <Item size="xs" className="min-h-12 px-0">
              <ItemContent>
                <ItemTitle>{dateOfDay(on)}</ItemTitle>
              </ItemContent>
              <ItemActions className="tabular-nums">
                {money(amount)}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("Remove the payment of {day}", { day: dateOfDay(on) })}
                  onClick={() =>
                    void client.update("invoice", invoice.id, {
                      payments: payments.toSpliced(index, 1),
                      ...(status === "paid" && { status: "issued" }),
                    })
                  }
                >
                  <XIcon />
                </Button>
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
      {payments.length > 0 && open > 0 && (
        <p className="text-right">
          <span className="text-muted-foreground">{t("Still open")}</span>{" "}
          <span className="font-medium tabular-nums">{money(open)}</span>
        </p>
      )}
      <Panel open={isAdding} onOpenChange={setIsAdding}>
        <PanelContent hasClose={false}>
          <PanelHeader>
            <PanelTitle>{t("Enter payment")}</PanelTitle>
          </PanelHeader>
          <PaymentForm invoice={invoice} open={open} onDone={() => setIsAdding(false)} />
        </PanelContent>
      </Panel>
    </Section>
  );
}

const amountField = fieldOf("income", "amount");

function PaymentForm({
  invoice,
  open,
  onDone,
}: {
  invoice: Invoice;
  open: number;
  onDone: () => void;
}) {
  const client = useClient();
  const [isWrong, setIsWrong] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const amount = amountField && fromInput(amountField, String(values.get("amount")));
    if (typeof amount !== "number" || !amount) return setIsWrong(true);
    const on = String(values.get("on")) || today();
    void client.update("invoice", invoice.id, {
      payments: [...invoice.data.payments, { on, amount }],
      ...(amount >= open && { status: "paid" }),
    });
    onDone();
  }

  return (
    <form onSubmit={save} className="flex flex-1 flex-col">
      <FieldGroup className="flex-1 px-6 max-md:pt-4">
        <Field data-invalid={isWrong || undefined}>
          <FieldLabel htmlFor="payment-amount">{t("Amount")}</FieldLabel>
          <Input
            id="payment-amount"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={(open / 100).toFixed(2)}
            aria-invalid={isWrong}
          />
          {isWrong && <FieldError>{t("Enter a number, for example 12500,00.")}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="payment-on">{t("Received on")}</FieldLabel>
          <Input id="payment-on" name="on" type="date" defaultValue={today()} />
        </Field>
      </FieldGroup>
      <PanelFooter className="flex-row justify-end border-t py-4">
        <PanelClose render={<Button variant="outline" />}>{t("Cancel")}</PanelClose>
        <Button type="submit">{t("Save")}</Button>
      </PanelFooter>
    </form>
  );
}
