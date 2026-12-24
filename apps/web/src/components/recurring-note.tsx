import { type EntityDataByType, paymentDirections } from "@unite/contracts";
import { ArrowRightIcon, RepeatIcon } from "lucide-react";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { addWorth, useDescribeWorth, type Worth } from "@/hooks/use-worth";
import { n, t } from "@/lib/i18n";
import { LinkButton } from "./link-button";
import { Note } from "./note";

type Direction = EntityDataByType["payment"]["direction"];

/**
 * What comes again and again has a page of its own. Whoever adds up the payments has to know that they are not
 * everything. `only` is the direction somebody is looking for.
 */
export function RecurringNote({ only }: { only: string }) {
  const today = useToday();
  const describe = useDescribeWorth();
  const current = useList("recurring_payment").filter(
    ({ data }) => !data.endsOn || data.endsOn >= today,
  );
  return paymentDirections
    .filter((direction) => !only || direction === only)
    .toReversed()
    .map((direction) => {
      const inside = current.filter(({ data }) => data.direction === direction);
      if (!inside.length) return null;
      const amount = describe(
        inside.reduce<Worth>((sum, { data }) => addWorth(sum, { [data.rhythm]: data.amount }), {}),
      );
      return (
        <Note
          key={direction}
          icon={RepeatIcon}
          tone="gray"
          action={
            <LinkButton size="sm" variant="outline" href={`/recurring-payments?only=${direction}`}>
              {t("Show")}
              <ArrowRightIcon data-icon="inline-end" />
            </LinkButton>
          }
        >
          {sentence(direction, inside.length)}{" "}
          <span className="font-medium tabular-nums">{amount}</span>
        </Note>
      );
    });
}

const sentence = (direction: Direction, count: number) =>
  direction === "out"
    ? n(count, "Plus {n} recurring expense:", "Plus {n} recurring expenses:")
    : n(count, "Plus {n} recurring income:", "Plus {n} recurring incomes:");
