import { CircleAlertIcon, HourglassIcon, TargetIcon } from "lucide-react";
import { Coverage } from "@/components/coverage";
import { CreateButton } from "@/components/create-record";
import { ExpenseCategories } from "@/components/expense-categories";
import { LinkButton } from "@/components/link-button";
import { Note } from "@/components/note";
import { Nothing } from "@/components/nothing";
import { OutlookList } from "@/components/outlook-list";
import { OutlookMonths } from "@/components/outlook-months";
import { Page } from "@/components/page";
import { Toolbar, Views } from "@/components/toolbar";
import { spans, useOutlook } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { type Unplanned, useUnplanned } from "@/hooks/use-unplanned";
import { nameOfOption } from "@/lib/fields";
import { n, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { setQuery, useAddress } from "@/lib/route";

const { icon } = places.finances;

/** Whether what comes in is enough for what goes out: what is sure, and what may still become something. */
export function FinancesPage() {
  const asked = new URLSearchParams(useAddress().query).get("view") ?? "";
  const view = spans.some(({ id }) => id === asked) ? asked : "";
  const finances = useOutlook(view);
  const unplanned = useUnplanned();
  const money = useMoney();
  return (
    <Page title={places.finances.title}>
      <Toolbar>
        <Views views={spans} current={view} onChange={(next) => setQuery({ view: next })} />
      </Toolbar>
      {finances.isEmpty ? (
        <Nothing
          icon={icon}
          title={t("Nothing to compare yet")}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <CreateButton type="expense" />
              <LinkButton size="sm" variant="outline" href="/income">
                {t("Go to the income")}
              </LinkButton>
            </div>
          }
        >
          {t(
            "Invoices, other income and expenses are compared here. Open opportunities and proposals count as potential by themselves.",
          )}
        </Nothing>
      ) : (
        <>
          <Coverage finances={finances} />
          {unplanned.length > 0 && view !== "last" && <Forgotten unplanned={unplanned} />}
          <OutlookMonths months={finances.months} undated={finances.undated} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="contents lg:flex lg:flex-col lg:gap-4">
              <OutlookList
                icon={TargetIcon}
                title={t("What the potential consists of")}
                href="/opportunities"
                parts={finances.chances}
                note={t("{amount}, as far as it is likely. {all} if all of it comes", {
                  amount: money(finances.in.possible, 0),
                  all: money(finances.atMost, 0),
                })}
                empty={t("No open opportunity or proposal. New ones appear here by themselves.")}
              />
              <ExpenseCategories categories={finances.categories} expenses={finances.expenses} />
            </div>
            <OutlookList
              icon={HourglassIcon}
              title={t("Fixed, but not here yet")}
              href="/income"
              parts={finances.open}
              empty={t("Nothing is on its way.")}
            />
          </div>
        </>
      )}
    </Page>
  );
}

/** Agreed on, and in no sum on this page. */
function Forgotten({ unplanned }: { unplanned: readonly Unplanned[] }) {
  const money = useMoney();
  const sum = unplanned.reduce((total, { amount }) => total + amount, 0);
  return (
    <Note icon={CircleAlertIcon} tone="amber">
      {n(
        unplanned.length,
        "Won, but neither charged nor planned, so it is missing here:",
        "{n} are won, but neither charged nor planned, so {amount} are missing here:",
        { amount: money(sum, 0) },
      )}{" "}
      {unplanned.map(({ entity, amount, rhythm }, index) => (
        <span key={`${entity.id} ${rhythm ?? ""}`}>
          {index > 0 && ", "}
          <a
            href={hrefOf(entity)}
            data-record={entity.id}
            className="font-medium underline underline-offset-4"
          >
            {titleOf(entity)}
          </a>{" "}
          <span className="text-muted-foreground tabular-nums">
            ({rhythm ? `${money(amount, 0)}, ${nameOfOption(rhythm)}` : money(amount, 0)})
          </span>
        </span>
      ))}
    </Note>
  );
}
