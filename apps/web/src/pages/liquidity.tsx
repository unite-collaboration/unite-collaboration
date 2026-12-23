import { ChartLineIcon, LandmarkIcon } from "lucide-react";
import { type FormEvent, lazy, Suspense, useState } from "react";
import { LiquidityFigures } from "@/components/liquidity-figures";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Section } from "@/components/section";
import { TableFrame } from "@/components/table-frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useForecast } from "@/hooks/use-forecast";
import { useMoney } from "@/hooks/use-settings";
import { useClient } from "@/hooks/use-sync";
import { today } from "@/hooks/use-today";
import { fieldOf, fromInput, shortDay } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Drawing charts takes a lot of code, so it only comes with this page. */
const BalanceChart = lazy(() => import("@/components/balance-chart"));

const WEEKS = 13;

/** Whether the money lasts: today, at the lowest point, and week by week. */
export function LiquidityPage() {
  const money = useMoney();
  const { latest, lowest, weeks, ...total } = useForecast(WEEKS);
  const isEmpty = !latest && !total.in && !total.out;
  if (isEmpty) {
    return (
      <Page title={t("Liquidity")} actions={<EnterBalance />}>
        <Nothing icon={ChartLineIcon} title={t("No forecast yet")} action={<EnterBalance />}>
          {t(
            "Enter what is in the bank today. Together with payments and recurring payments, it shows how long the money lasts.",
          )}
        </Nothing>
      </Page>
    );
  }
  return (
    <Page title={t("Liquidity")} actions={<EnterBalance />}>
      <LiquidityFigures weeks={WEEKS} />
      <Suspense fallback={<Skeleton className="h-92 rounded-2xl" />}>
        <BalanceChart weeks={weeks} lowest={lowest} />
      </Suspense>
      <Section title={t("Week by week")}>
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-muted-foreground">{t("Week from")}</TableHead>
                <TableHead className="text-right text-muted-foreground">{t("In")}</TableHead>
                <TableHead className="text-right text-muted-foreground">{t("Out")}</TableHead>
                <TableHead className="text-right text-muted-foreground">{t("Balance")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="tabular-nums">
              {weeks.map((week) => (
                <TableRow key={week.from}>
                  <TableCell>
                    {shortDay(week.from)}
                    {week.from === lowest.from && (
                      <Badge variant="secondary" className="ml-2">
                        {t("Lowest")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {week.in ? `+${money(week.in)}` : ""}
                  </TableCell>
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
        </TableFrame>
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
        {t("Enter balance")}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t("Balance of the bank account")}</SheetTitle>
            <SheetDescription>{t("The forecast starts from the latest one.")}</SheetDescription>
          </SheetHeader>
          <BalanceForm onDone={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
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
    <form onSubmit={save} className="flex flex-1 flex-col">
      <FieldGroup className="flex-1 px-6">
        <Field data-invalid={isWrong || undefined}>
          <FieldLabel htmlFor="balance-amount">{t("Amount")}</FieldLabel>
          <Input
            id="balance-amount"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={isWrong}
          />
          {isWrong && <FieldError>{t("Enter a number, for example 12500,00.")}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="balance-on">{t("Day")}</FieldLabel>
          <Input id="balance-on" name="on" type="date" defaultValue={today()} />
        </Field>
      </FieldGroup>
      <SheetFooter className="flex-row justify-end border-t py-4">
        <SheetClose render={<Button variant="outline" />}>{t("Cancel")}</SheetClose>
        <Button type="submit">{t("Save")}</Button>
      </SheetFooter>
    </form>
  );
}
