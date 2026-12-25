import { CheckIcon, PencilIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemTitle } from "@/components/ui/item";
import { useDates } from "@/hooks/use-dates";
import { useMoney } from "@/hooks/use-settings";
import { useClient } from "@/hooks/use-sync";
import type { Movement } from "@/lib/finances";
import { locale, t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { invoiceForIncome } from "@/lib/proposals";
import { navigate } from "@/lib/route";
import { CreateDialog } from "./create-record";
import { LinkButton } from "./link-button";
import { Section } from "./section";

const longDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, { dateStyle: "long" });

/** When it is due next. A single date can be paid as planned, or turn out differently. */
export function RecurringDates({ entity }: { entity: Movement }) {
  const { id, data } = entity;
  const client = useClient();
  const money = useMoney();
  const { open, settle } = useDates(entity);
  const [changing, setChanging] = useState<string>();
  const { title, category, companyId, contactId, projectId } = data;
  const charge = async (on: string) => {
    if (entity.type !== "income") return;
    navigate(hrefOf({ type: "invoice", id: await invoiceForIncome(client, entity, on) }));
  };
  return (
    <Section title={t("Next dates")}>
      {open.length === 0 && <p className="text-muted-foreground">{t("No more dates.")}</p>}
      <ul className="flex flex-col empty:hidden">
        {open.map(({ on, isDue, single, invoice }, index) => (
          <li key={on} className="border-b last:border-b-0">
            <Item size="xs" className="min-h-12 px-0">
              <ItemContent>
                <ItemTitle>
                  {longDay(on)}
                  {isDue && <Badge variant="secondary">{t("Due")}</Badge>}
                </ItemTitle>
              </ItemContent>
              <ItemActions className="flex-wrap tabular-nums">
                {single ? (
                  <a href={hrefOf(single)} className="hover:underline">
                    {single.data.amount ? money(single.data.amount) : t("Skipped")}
                  </a>
                ) : (
                  money(data.amount)
                )}
                {invoice ? (
                  <LinkButton size="sm" variant="ghost" href={hrefOf(invoice)}>
                    {invoice.data.number ?? t("Invoice")}
                  </LinkButton>
                ) : (
                  entity.type === "income" &&
                  !single && (
                    <Button
                      className="h-auto min-h-8 whitespace-normal text-left"
                      variant="ghost"
                      size="sm"
                      onClick={() => void charge(on)}
                    >
                      {t("Write invoice")}
                    </Button>
                  )
                )}
                {!single && !invoice && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("Change only {day}", { day: longDay(on) })}
                    onClick={() => setChanging(on)}
                  >
                    <PencilIcon />
                  </Button>
                )}
                {index === 0 && (
                  <Button variant="outline" size="sm" onClick={() => void settle(on)}>
                    <CheckIcon data-icon="inline-start" />
                    {single || invoice ? t("Settled") : t("Paid as planned")}
                  </Button>
                )}
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
      {changing && (
        <CreateDialog
          type={entity.type}
          preset={{
            title,
            category,
            companyId,
            contactId,
            projectId,
            ...("proposalId" in data && { proposalId: data.proposalId }),
            recurringId: id,
            recurringOn: changing,
          }}
          suggest={{
            amount: (data.amount / 100).toFixed(2),
            tax: (data.tax / 100).toFixed(2),
            dueOn: changing,
          }}
          title={longDay(changing)}
          description={t("Only this date changes. An amount of 0 skips it.")}
          open
          onOpenChange={(open) => !open && setChanging(undefined)}
        />
      )}
    </Section>
  );
}
