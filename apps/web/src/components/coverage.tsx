import type { ReactNode } from "react";
import type { Finances } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { locale, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How sure money is looks the same everywhere: full, half, and striped. */
export const certaintyFills = {
  done: "bg-tone-green",
  fixed: "bg-tone-green/50",
  possible: "striped text-tone-green/70",
} as const;

/** Expenses are no good or bad news, so they are grey. A forecast is striped, like all that is not certain. */
export const expenseFills = {
  sure: "bg-muted-foreground/55",
  forecast: "striped text-muted-foreground/70",
} as const;

/**
 * The one question of the page: is what comes in enough for what goes out? With `about`, it is only a part of the money, and
 * nobody can say that.
 */
export function Coverage({ finances, about }: { finances: Finances; about?: string | undefined }) {
  const money = useMoney();
  const { in: income, out, fixed, expenses, covered, coveredAtMost } = finances;
  const left = fixed - expenses;
  const whole = Math.max(fixed + income.possible, expenses, 1);
  const part = (amount: number) => `${(amount * 100) / whole}%`;
  const parts = [
    { id: "done", name: t("Received"), amount: income.done },
    { id: "fixed", name: t("Fixed"), amount: income.fixed },
    { id: "possible", name: t("Potential"), amount: income.possible },
  ] as const;
  const results = [
    { name: t("Left for certain"), amount: left },
    ...(income.possible
      ? [{ name: t("Left with potential"), amount: left + income.possible }]
      : []),
  ];
  return (
    <section
      aria-label={t("Income and expenses")}
      className="flex flex-col gap-6 rounded-2xl border bg-card p-5 sm:p-6"
    >
      <h2 className="max-w-3xl text-balance font-semibold text-xl tracking-tight sm:text-2xl">
        {about ? (
          <>
            {about}
            <PartOfAll finances={finances} />
          </>
        ) : (
          <Sentence {...{ fixed, expenses, covered, coveredAtMost }} />
        )}
      </h2>
      <div className="flex flex-col gap-2">
        {(!about || fixed + income.possible > 0) && (
          <Line label={t("Income")} amount={money(fixed + income.possible, 0)}>
            <div className="flex h-9 gap-0.5 overflow-hidden rounded-lg">
              {parts.map(
                ({ id, name, amount }) =>
                  amount > 0 && (
                    <div
                      key={id}
                      title={`${name}: ${money(amount, 0)}`}
                      className={cn("min-w-1", certaintyFills[id])}
                      style={{ width: part(amount) }}
                    />
                  ),
              )}
            </div>
          </Line>
        )}
        {(!about || expenses > 0) && (
          <Line label={t("Expenses")} amount={money(expenses, 0)}>
            <div className="flex h-9 gap-0.5 overflow-hidden rounded-lg">
              {[
                { name: t("Expenses"), amount: expenses - out.possible, look: expenseFills.sure },
                { name: t("Forecast"), amount: out.possible, look: expenseFills.forecast },
              ].map(
                ({ name, amount, look }) =>
                  amount > 0 && (
                    <div
                      key={name}
                      title={`${name}: ${money(amount, 0)}`}
                      className={cn("min-w-1", look)}
                      style={{ width: part(amount) }}
                    />
                  ),
              )}
            </div>
          </Line>
        )}
      </div>
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        {(about && !fixed && !income.possible ? [] : parts).map(({ id, name, amount }) => (
          <div key={id} className="flex flex-wrap items-center gap-x-2">
            <dt className="flex items-center gap-2 text-muted-foreground">
              <span aria-hidden="true" className={cn("size-3 rounded-sm", certaintyFills[id])} />
              {name}
            </dt>
            <dd className="font-medium tabular-nums">{money(amount, 0)}</dd>
          </div>
        ))}
        {out.possible > 0 && (
          <div className="flex flex-wrap items-center gap-x-2">
            <dt className="flex items-center gap-2 text-muted-foreground">
              <span aria-hidden="true" className={cn("size-3 rounded-sm", expenseFills.forecast)} />
              {t("Expenses that are a forecast")}
            </dt>
            <dd className="font-medium tabular-nums">{money(out.possible, 0)}</dd>
          </div>
        )}
      </dl>
      {!about && (
        <dl className="flex flex-wrap gap-x-10 gap-y-3 border-t pt-4">
          {results.map(({ name, amount }) => (
            <div key={name}>
              <dt className="text-muted-foreground text-sm">{name}</dt>
              <dd
                className={cn("font-semibold text-lg tabular-nums", amount < 0 && "text-tone-red")}
              >
                {money(amount, 0)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

const Line = ({
  label,
  amount,
  children,
}: {
  label: string;
  amount: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1">
    <p className="flex flex-wrap justify-between gap-x-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{amount}</span>
    </p>
    {children}
  </div>
);

function Sentence({
  fixed,
  expenses,
  covered,
  coveredAtMost,
}: Pick<Finances, "fixed" | "expenses" | "covered" | "coveredAtMost">) {
  if (!expenses) return t("No expenses yet.");
  if (!fixed && !coveredAtMost) return t("Nothing covers the expenses yet.");
  const first =
    covered >= 100
      ? t("Fixed income covers all expenses: {n}%.", { n: covered })
      : t("Fixed income covers {n}% of the expenses.", { n: covered });
  if (coveredAtMost === covered) return first;
  return (
    <>
      {first}{" "}
      <span className="text-muted-foreground">
        {t("With the potential, it is {n}%.", { n: coveredAtMost })}
      </span>
    </>
  );
}

/** How much of everything it is, so that a part can be judged as well. */
function PartOfAll({ finances }: { finances: Finances }) {
  const { in: income, expenses, categories } = finances;
  const share = (direction: "in" | "out", part: number) => {
    const all = categories
      .filter((each) => each.direction === direction)
      .reduce((sum, { amount }) => sum + amount, 0);
    return part && all ? (part / all).toLocaleString(locale, { style: "percent" }) : undefined;
  };
  const received = share("in", income.done + income.fixed + income.possible);
  const spent = share("out", expenses);
  if (!received && !spent) return null;
  const parts = [
    received && t("{part} of the income", { part: received }),
    spent && t("{part} of the expenses", { part: spent }),
  ];
  return (
    <span className="block text-base text-muted-foreground">
      {parts.filter(Boolean).join(", ")}
    </span>
  );
}
