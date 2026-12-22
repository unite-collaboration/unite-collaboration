import { forecast } from "@unite/contracts";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "./fields";
import { useClient, useList } from "./use-sync";

/** The next weeks of the bank account. */
export function useForecast(weeks = 13) {
  const balances = useList("balance").map(({ data }) => data);
  const payments = useList("payment").map(({ data }) => data);
  return forecast(balances, payments, today(), weeks);
}

/** Of this device, not of Greenwich. */
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function Forecast() {
  const client = useClient();
  const weeks = useForecast();

  function note(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const euros = Number(String(new FormData(form).get("amount")).replace(",", "."));
    if (!Number.isFinite(euros)) return;
    void client.create("balance", { on: today(), amount: Math.round(euros * 100) });
    form.reset();
  }

  return (
    <section
      aria-label="Forecast"
      className="mx-auto grid w-full max-w-5xl gap-2 overflow-x-auto p-4 pb-0 text-sm"
    >
      <table className="text-right tabular-nums">
        <thead className="text-muted-foreground text-xs">
          <tr>
            <th className="p-1 text-left font-normal">Week from</th>
            <th className="p-1 font-normal">In</th>
            <th className="p-1 font-normal">Out</th>
            <th className="p-1 font-normal">Balance</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.from}>
              <td className="p-1 text-left">
                {new Date(`${week.from}T00:00:00`).toLocaleDateString()}
              </td>
              <td className="p-1">{week.in ? formatMoney(week.in) : ""}</td>
              <td className="p-1">{week.out ? formatMoney(week.out) : ""}</td>
              <td className={`p-1 ${week.balance < 0 ? "text-destructive" : ""}`}>
                {formatMoney(week.balance)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form onSubmit={note} className="flex gap-2">
        <Input
          name="amount"
          inputMode="decimal"
          aria-label="Bank balance today"
          placeholder="Bank balance today"
        />
        <Button type="submit" variant="outline">
          Save balance
        </Button>
      </form>
    </section>
  );
}
