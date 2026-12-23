import { ChartLineIcon, LandmarkIcon } from "lucide-react";
import { type FormEvent, lazy, Suspense, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { Nothing } from "../components/nothing";
import { Page } from "../components/page";
import { Section } from "../components/section";
import { fieldOf, fromInput, shortDay } from "../fields";
import { useForecast } from "../use-forecast";
import { useMoney } from "../use-settings";
import { useClient } from "../use-sync";
import { today } from "../use-today";

/** Drawing charts takes a lot of code, so it only comes with this page. */
const BalanceChart = lazy(() => import("../components/balance-chart"));

const WEEKS = 13;

/** Whether the money lasts: today, at the lowest point, and week by week. */
export function LiquidityPage() {
  const money = useMoney();
  const { latest, lowest, weeks, ...total } = useForecast(WEEKS);
  const isEmpty = !latest && !total.in && !total.out;
  if (isEmpty) {
    return (
      <Page title="Liquidity" actions={<EnterBalance />}>
        <Nothing icon={ChartLineIcon} title="No forecast yet" action={<EnterBalance />}>
          Enter what is in the bank today. Together with payments and recurring payments, it shows
          how long the money lasts.
        </Nothing>
      </Page>
    );
  }
  const cards = [
    {
      title: "In the bank",
      value: latest ? money(latest.amount, 0) : "Unknown",
      note: latest ? `Entered for ${shortDay(latest.on)}` : "Enter the balance of your account",
    },
    {
      title: "Lowest point",
      value: money(lowest.balance, 0),
      note: `In the week from ${shortDay(lowest.from)}`,
      isBad: lowest.balance < 0,
    },
    { title: "Coming in", value: money(total.in, 0), note: `In the next ${WEEKS} weeks` },
    { title: "Going out", value: money(total.out, 0), note: `In the next ${WEEKS} weeks` },
  ];
  return (
    <Page title="Liquidity" actions={<EnterBalance />}>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {cards.map(({ title, value, note, isBad }) => (
          <Card key={title} size="sm">
            <CardHeader>
              <CardDescription>{title}</CardDescription>
              <CardTitle
                className={cn("font-semibold text-2xl tabular-nums", isBad && "text-destructive")}
              >
                {value}
              </CardTitle>
            </CardHeader>
            <CardFooter className="text-muted-foreground">{note}</CardFooter>
          </Card>
        ))}
      </div>
      <Suspense fallback={<Skeleton className="h-92 rounded-2xl" />}>
        <BalanceChart weeks={weeks} lowest={lowest} />
      </Suspense>
      <Section title="Week by week">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-muted-foreground">Week from</TableHead>
              <TableHead className="text-right text-muted-foreground">In</TableHead>
              <TableHead className="text-right text-muted-foreground">Out</TableHead>
              <TableHead className="text-right text-muted-foreground">Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="tabular-nums">
            {weeks.map((week) => (
              <TableRow key={week.from}>
                <TableCell>
                  {shortDay(week.from)}
                  {week.from === lowest.from && (
                    <Badge variant="secondary" className="ml-2">
                      Lowest
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">{week.in ? `+${money(week.in)}` : ""}</TableCell>
                <TableCell className="text-right text-muted-foreground">
                  {week.out ? `−${money(week.out)}` : ""}
                </TableCell>
                <TableCell
                  className={cn("text-right font-medium", week.balance < 0 && "text-destructive")}
                >
                  {money(week.balance)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </Page>
  );
}

function EnterBalance() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <LandmarkIcon data-icon="inline-start" />
        Enter balance
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Balance of the bank account</DialogTitle>
            <DialogDescription>The forecast starts from the latest one.</DialogDescription>
          </DialogHeader>
          <BalanceForm onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function BalanceForm({ onDone }: { onDone: () => void }) {
  const client = useClient();
  const [isWrong, setIsWrong] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = fieldOf("balance", "amount");
    const amount = field && fromInput(field, String(values.get("amount")));
    if (typeof amount !== "number") return setIsWrong(true);
    void client.create("balance", { on: String(values.get("on")) || today(), amount });
    onDone();
  }

  return (
    <form onSubmit={save} className="contents">
      <FieldGroup>
        <Field data-invalid={isWrong || undefined}>
          <FieldLabel htmlFor="balance-amount">Amount</FieldLabel>
          <Input
            id="balance-amount"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={isWrong}
          />
          {isWrong && <FieldError>Enter a number, for example 12500,00.</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="balance-on">Day</FieldLabel>
          <Input id="balance-on" name="on" type="date" defaultValue={today()} />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}
