import { formatMoney } from "@/lib/fields";
import { useClient, useList } from "./use-sync";

/** Writes amounts in the currency of the workspace, also after somebody changed it. */
export function useMoney() {
  const client = useClient();
  useList("settings");
  return (cents: number, digits?: number) => formatMoney(client, cents, digits);
}
