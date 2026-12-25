import type { Advance, InvoiceTotal } from "@unite/contracts";
import { useMoney } from "@/hooks/use-settings";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface SumsProps {
  total: Omit<InvoiceTotal, "sum">;
  advances: readonly Advance[];
  hasTax: boolean;
}

/** What an invoice adds up to, in the same order as on paper. */
export function Sums({ total, advances, hasTax }: SumsProps) {
  const money = useMoney();
  const { discount, net, taxes, gross, payable } = total;
  const rows: [label: string, amount: number, isMain?: boolean][] = [
    ...(discount ? [[t("Discount"), -discount] as [string, number]] : []),
    ...(hasTax
      ? [
          [t("Net"), net] as [string, number],
          ...taxes.map(({ rate, tax }): [string, number] => [t("VAT {rate}%", { rate }), tax]),
        ]
      : []),
    [t("Total"), gross, true],
    ...advances.map((each): [string, number] => [
      t("Advance {number}", { number: each.number }),
      -each.gross,
    ]),
    ...(advances.length ? [[t("To pay"), payable, true] as [string, number, boolean]] : []),
  ];
  return (
    <dl className="-mt-3 ml-auto grid grid-cols-[auto_auto] gap-x-10 gap-y-1.5 px-2 text-right text-sm tabular-nums">
      {rows.map(([label, amount, isMain]) => (
        <div key={label} className={cn("contents", isMain && "font-semibold *:pt-1.5")}>
          <dt className={cn(!isMain && "text-muted-foreground")}>{label}</dt>
          <dd>{money(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
