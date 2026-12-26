import { ReceiptTextIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useList } from "@/hooks/use-sync";
import type { Movement } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { RecordRow } from "./record-rows";
import { Section } from "./section";
import { SingleDateDialog } from "./single-date-dialog";

/** What a forecast for one time is waiting for. Once there is a bill, only that counts. */
export function BillOfForecast({ forecast }: { forecast: Movement }) {
  const [isOpen, setIsOpen] = useState(false);
  const bills = useList("expense").filter(({ data }) => data.recurringId === forecast.id);
  return (
    <Section title={t("Bill")}>
      <p className="text-muted-foreground">
        {bills.length
          ? t("The bill has taken the place of this forecast.")
          : t("This amount counts until the bill is there.")}
      </p>
      <ul className="divide-y rounded-xl border empty:hidden">
        {bills.map((bill) => (
          <RecordRow key={bill.id} entity={bill} />
        ))}
      </ul>
      <Button variant="outline" size="sm" className="self-start" onClick={() => setIsOpen(true)}>
        <ReceiptTextIcon data-icon="inline-start" />
        {bills.length ? t("Enter another bill") : t("Enter bill")}
      </Button>
      <SingleDateDialog
        entity={forecast}
        on={forecast.data.dueOn}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </Section>
  );
}
