import { CircleAlertIcon, HourglassIcon, TargetIcon } from "lucide-react";
import { useMemo } from "react";
import { CategoriesFilter } from "@/components/category-filter";
import { CategoryShare } from "@/components/category-share";
import { Coverage } from "@/components/coverage";
import { CreateButton } from "@/components/create-record";
import { FilterMenu } from "@/components/filter-menu";
import { LinkButton } from "@/components/link-button";
import { Note } from "@/components/note";
import { Nothing } from "@/components/nothing";
import { OutlookList } from "@/components/outlook-list";
import { OutlookMonths } from "@/components/outlook-months";
import { Page } from "@/components/page";
import { Toolbar, Views } from "@/components/toolbar";
import { spans, useOutlook } from "@/hooks/use-outlook";
import { useMoney } from "@/hooks/use-settings";
import { useList } from "@/hooks/use-sync";
import { type Unplanned, useUnplanned } from "@/hooks/use-unplanned";
import { useDescribeWorth } from "@/hooks/use-worth";
import { WITHOUT } from "@/lib/categories";
import { locale, n, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { setQuery, useAddress } from "@/lib/route";

const { icon } = places.finances;

/** Whether what comes in is enough for what goes out: what is sure, and what may still become something. */
export function FinancesPage() {
  const params = new URLSearchParams(useAddress().query);
  const asked = params.get("view") ?? "";
  const view = spans.some(({ id }) => id === asked) ? asked : "";
  const { chosen, names, choose } = useChosenCategories(params.get("category") ?? "");
  const finances = useOutlook(view, chosen);
  const unplanned = useUnplanned();
  const money = useMoney();
  return (
    <Page title={places.finances.title}>
      <Toolbar>
        <Views views={spans} current={view} onChange={(next) => setQuery({ view: next })} />
        <FilterMenu count={chosen.length} onClear={() => choose([])}>
          <CategoriesFilter chosen={chosen} onChange={choose} />
        </FilterMenu>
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
          {t("Income next to expenses, with open opportunities as potential.")}
        </Nothing>
      ) : (
        <>
          <Coverage finances={finances} about={chosen.length ? names : undefined} />
          {unplanned.length > 0 && view !== "last" && !chosen.length && (
            <Forgotten unplanned={unplanned} />
          )}
          <OutlookMonths
            months={finances.months}
            entries={finances.entries}
            undated={finances.undated}
          />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <CategoryShare
                direction="in"
                categories={finances.categories}
                chosen={chosen}
                onChoose={choose}
              />
              <OutlookList
                icon={TargetIcon}
                title={t("Potential")}
                href="/opportunities"
                parts={finances.chances}
                note={t("{amount} likely, {all} at most", {
                  amount: money(finances.in.possible, 0),
                  all: money(finances.atMost, 0),
                })}
                empty={t("No open opportunities or proposals.")}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <CategoryShare
                direction="out"
                categories={finances.categories}
                chosen={chosen}
                onChoose={choose}
              />
              <OutlookList
                icon={HourglassIcon}
                title={t("Fixed, but not here yet")}
                href="/income"
                parts={finances.open}
                empty={t("Nothing is on its way.")}
              />
            </div>
          </div>
        </>
      )}
    </Page>
  );
}

/** What the page is narrowed down to. Those that are gone by now do not count. */
function useChosenCategories(asked: string) {
  const categories = useList("category");
  return useMemo(() => {
    const isKnown = (id: string) => id === WITHOUT || categories.some((each) => each.id === id);
    const chosen = asked.split(",").filter(isKnown);
    const names = new Intl.ListFormat(locale).format(
      chosen.map(
        (id) => titleOf(categories.find((each) => each.id === id)) || t("Without category"),
      ),
    );
    return { chosen, names, choose: (ids: string[]) => setQuery({ category: ids.join(",") }) };
  }, [asked, categories]);
}

/** Agreed on, and in no sum on this page. */
function Forgotten({ unplanned }: { unplanned: readonly Unplanned[] }) {
  const describe = useDescribeWorth();
  return (
    <Note icon={CircleAlertIcon} tone="amber">
      {n(
        unplanned.length,
        "Won, but no date for the payment yet:",
        "{n} won, but no date for the payment yet:",
      )}{" "}
      {unplanned.map(({ entity, worth }, index) => (
        <span key={entity.id}>
          {index > 0 && ", "}
          <a
            href={hrefOf(entity)}
            data-record={entity.id}
            className="font-medium underline underline-offset-4"
          >
            {titleOf(entity)}
          </a>{" "}
          <span className="text-muted-foreground tabular-nums">({describe(worth, 0)})</span>
        </span>
      ))}
    </Note>
  );
}
