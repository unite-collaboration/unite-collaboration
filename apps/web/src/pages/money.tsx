import { SearchIcon, SearchXIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { AskClaude } from "@/components/ask-claude";
import { CreateButton, CreateDialog } from "@/components/create-record";
import { FilterField, FilterMenu } from "@/components/filter-menu";
import { ChoiceFilter } from "@/components/filter-select";
import { MoneyList } from "@/components/money-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Toolbar, Views } from "@/components/toolbar";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { type MoneyView, useMoneyList } from "@/hooks/use-money-list";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf, newNameOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { navigate, setQuery, useAddress } from "@/lib/route";

interface View {
  id: MoneyView;
  title: string;
}

const incomeViews: View[] = [
  { id: "", title: t("Outstanding") },
  { id: "done", title: t("Received") },
  { id: "regular", title: t("Regular") },
  { id: "invoices", title: t("Invoices") },
];
const expenseViews: View[] = [
  { id: "", title: t("Outstanding") },
  { id: "done", title: t("Paid") },
  { id: "regular", title: t("Regular") },
  { id: "forecast", title: t("Forecast") },
];

/** The rest of an invoice is on its page. */
const openInvoice = (id: string) => navigate(hrefOf({ type: "invoice", id }));

/** What customers pay with an invoice, and whatever else comes in. */
export function IncomePage() {
  const { section } = useAddress();
  const other = <CreateOther />;
  return (
    <MoneyPage
      type="income"
      views={incomeViews}
      usual={section === "invoices" ? "invoices" : ""}
      actions={
        <>
          <AskClaude about="statement" />
          {other}
          <CreateButton type="invoice" onCreated={openInvoice} />
        </>
      }
      empty={t(
        "Write an invoice, or note what else comes in, such as a grant or a contract that pays every month.",
      )}
    />
  );
}

/** What has to be paid, once or again and again. The bill is attached to it. */
export function ExpensesPage() {
  const isForecast = new URLSearchParams(useAddress().query).get("view") === "forecast";
  return (
    <MoneyPage
      type="expense"
      views={expenseViews}
      usual=""
      actions={
        <>
          <AskClaude about="receipts" />
          {isForecast ? (
            <CreateButton
              key="forecast"
              type="expense"
              title={t("New forecast")}
              description={t(
                "About what it will cost, once or again and again. It counts until the bill is there.",
              )}
              suggest={{ isForecast: "true" }}
            />
          ) : (
            <CreateButton type="expense" />
          )}
        </>
      }
      empty={t(
        "Note what you pay, once or every month, and attach the bill. With Claude, it is enough to give it the files.",
      )}
    />
  );
}

function CreateOther() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="max-sm:hidden" onClick={() => setIsOpen(true)}>
        {newNameOf("income")}
      </Button>
      <CreateDialog type="income" open={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}

interface MoneyPageProps {
  type: "income" | "expense";
  views: readonly View[];
  usual: MoneyView;
  actions: ReactNode;
  empty: string;
}

function MoneyPage({ type, views, usual, actions, empty }: MoneyPageProps) {
  const { section, query } = useAddress();
  const params = new URLSearchParams(query);
  /** Invoices have an address of their own, but no page. */
  const show = (next: string) => {
    if (section === "invoices") navigate(`/income${next && `?view=${next}`}`);
    else setQuery({ view: next, only: "" });
  };
  const view = (views.find(({ id }) => id === params.get("view"))?.id ?? usual) as MoneyView;
  const [only, find] = [params.get("only") ?? "", params.get("find") ?? ""];
  const { groups, isEmpty } = useMoneyList(type, view, { category: only, find });
  const { title, icon } = places[type === "income" ? "income" : "expenses"];
  const category = fieldOf(type, "category");
  const hasChoice = category?.kind === "choice" && view !== "invoices";
  if (isEmpty) {
    return (
      <Page title={title} actions={actions}>
        <Nothing icon={icon} title={t("{things}: nothing yet", { things: title })}>
          {empty}
        </Nothing>
      </Page>
    );
  }
  return (
    <Page title={title} actions={actions}>
      <Toolbar>
        <Views views={views} current={view} onChange={show} />
        <FilterMenu
          count={[hasChoice && only, find].filter(Boolean).length}
          onClear={() => setQuery({ only: "", find: "" })}
        >
          {hasChoice && (
            <ChoiceFilter
              field={category}
              value={only}
              onChange={(value) => setQuery({ only: value })}
            />
          )}
          <FilterField label={t("Name")}>
            {(id) => (
              <InputGroup className="h-8 w-56">
                <InputGroupInput
                  id={id}
                  type="search"
                  aria-label={t("Filter by name")}
                  placeholder={t("Filter by name")}
                  value={find}
                  onChange={(event) => setQuery({ find: event.target.value })}
                />
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
              </InputGroup>
            )}
          </FilterField>
        </FilterMenu>
      </Toolbar>
      {groups.length ? (
        <MoneyList groups={groups} view={view} />
      ) : (
        <Nothing icon={find || only ? SearchXIcon : icon} title={t("Nothing here")}>
          {find || only
            ? t("Nothing in this list matches what you are looking for.")
            : nothing[type][view]}
        </Nothing>
      )}
    </Page>
  );
}

const nothing: Record<"income" | "expense", Record<MoneyView, string>> = {
  income: {
    "": t("Nobody owes you anything right now."),
    done: t("Nothing has come in yet."),
    regular: t("Nothing comes in again and again. Choose how often when you add an income."),
    forecast: "",
    invoices: t("No invoices yet."),
  },
  expense: {
    "": t("Everything is paid."),
    done: t("Nothing has been paid yet."),
    regular: t("Nothing has to be paid again and again. Choose how often when you add an expense."),
    forecast: t(
      "Nothing is expected. Add what you will spend, such as about 200 every month for servers. Each bill then takes the place of its forecast.",
    ),
    invoices: "",
  },
};
