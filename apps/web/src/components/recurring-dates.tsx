import type { LocalEntity } from "@unite/sync";
import { CheckIcon, PencilIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemTitle } from "@/components/ui/item";
import { useDates } from "@/hooks/use-dates";
import { useMoney } from "@/hooks/use-settings";
import { toInput } from "@/lib/fields";
import { locale, t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { CreateDialog } from "./create-record";
import { Section } from "./section";

const longDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(locale, { dateStyle: "long" });

/** When it is due next. A single date can be paid as planned, or turn out differently. */
export function RecurringDates({ entity }: { entity: LocalEntity<"recurring_payment"> }) {
  const { id, data } = entity;
  const money = useMoney();
  const { open, settle } = useDates(entity);
  const [changing, setChanging] = useState<string>();
  const { title, direction, category, companyId, contactId, projectId, proposalId } = data;
  return (
    <Section title={t("Next dates")}>
      {open.length === 0 && <p className="text-muted-foreground">{t("No more dates.")}</p>}
      <ul className="flex flex-col empty:hidden">
        {open.map(({ on, isDue, payment }, index) => (
          <li key={on} className="border-b last:border-b-0">
            <Item size="xs" className="min-h-12 px-0">
              <ItemContent>
                <ItemTitle>
                  {longDay(on)}
                  {isDue && <Badge variant="secondary">{t("Due")}</Badge>}
                </ItemTitle>
              </ItemContent>
              <ItemActions className="tabular-nums">
                {payment ? (
                  <a href={hrefOf(payment)} className="hover:underline">
                    {payment.data.amount ? money(payment.data.amount) : t("Skipped")}
                  </a>
                ) : (
                  money(data.amount)
                )}
                {!payment && (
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
                    {payment ? t("Settled") : t("Paid as planned")}
                  </Button>
                )}
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
      {changing && (
        <CreateDialog
          type="payment"
          preset={{
            title,
            direction,
            category,
            companyId,
            contactId,
            projectId,
            proposalId,
            recurringId: id,
            recurringOn: changing,
          }}
          suggest={{
            amount: toInput(
              { kind: "money", name: "amount", label: "", required: true },
              data.amount,
            ),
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
