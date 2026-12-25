import type { EntityDataByType } from "@unite/contracts";
import { useMoney } from "@/hooks/use-settings";
import { useToday } from "@/hooks/use-today";
import { textTones } from "@/lib/choices";
import { dateOfDay } from "@/lib/fields";
import { t } from "@/lib/i18n";

/** How much it is, and whether anybody still has to pay it. */
export function PaymentFact({ data }: { data: EntityDataByType["payment"] }) {
  const money = useMoney();
  const { amount, paidOn, dueOn } = data;
  const isLate = !paidOn && dueOn < useToday();
  const day = dateOfDay(dueOn);
  return (
    <>
      {/* There is little room, so cents are only there if there are any. */}
      {money(amount, amount % 100 ? 2 : 0)}
      {" · "}
      <span className={paidOn ? textTones.green : isLate ? textTones.red : undefined}>
        {paidOn ? t("Paid") : isLate ? t("Overdue since {day}", { day }) : t("Due {day}", { day })}
      </span>
    </>
  );
}
