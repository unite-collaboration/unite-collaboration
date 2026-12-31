import { isForecast } from "@unite/contracts";
import { formatMoney } from "@/lib/fields";
import type { Movement } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { useClient, useList } from "./use-sync";

/** Writes amounts in the currency of the workspace, also after somebody changed it. */
export function useMoney() {
  const client = useClient();
  useList("settings");
  return (cents: number, digits?: number) => formatMoney(client, cents, digits);
}

const netOf = ({ amount, tax }: Movement["data"]) => amount - tax;

/** What something comes to, without VAT. Of a forecast, nobody knows it exactly. */
export function useAmountOf() {
  const money = useMoney();
  return (data: Movement["data"]) =>
    isForecast(data) ? t("about {amount}", { amount: money(netOf(data)) }) : money(netOf(data));
}
