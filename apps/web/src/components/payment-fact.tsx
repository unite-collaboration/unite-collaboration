import type { LocalEntity } from "@unite/sync";
import { useMoney } from "@/hooks/use-settings";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { useAmountOf } from "@/hooks/use-worth";
import { textTones } from "@/lib/choices";
import { nameOfOption } from "@/lib/fields";
import { type Invoice, type Movement, standingOf } from "@/lib/finances";

/** How much it is, and whether anybody still has to pay it. */
export function PaymentFact({ entity }: { entity: LocalEntity }) {
  const money = useMoney();
  const today = useToday();
  useList("line_item");
  const amount = useAmountOf()(entity);
  const known = entity as Movement | Invoice;
  const rhythm = "rhythm" in known.data ? known.data.rhythm : null;
  const { text, tone } = standingOf(known, today);
  return (
    <>
      {/* There is little room, so cents are only there if there are any. */}
      {money(amount, amount % 100 ? 2 : 0)}
      {" · "}
      {rhythm ? nameOfOption(rhythm) : <span className={textTones[tone]}>{text}</span>}
    </>
  );
}
