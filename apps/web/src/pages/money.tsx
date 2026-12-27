import { PlusIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { AskClaude } from "@/components/ask-claude";
import { CreateButton, CreateDialog, openInvoice } from "@/components/create-record";
import { FilterField, FilterMenu } from "@/components/filter-menu";
import { ChoiceFilter } from "@/components/filter-select";
import { MoneyList } from "@/components/money-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Toolbar, Views } from "@/components/toolbar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { type MoneyView, useMoneyList } from "@/hooks/use-money-list";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { newNameOf } from "@/lib/links";
import { places, typeIcons } from "@/lib/navigation";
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

/** What customers pay with an invoice, and whatever else comes in. */
export function IncomePage() {
  const { section } = useAddress();
  return (
    <MoneyPage
      type="income"
      views={incomeViews}
      usual={section === "invoices" ? "invoices" : ""}
      actions={
        <>
          <AskClaude about="statement" />
          <CreateIncome />
        </>
      }
      empty={t("Invoices, and whatever else comes in.")}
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
              description={t("Counts until the bill is there.")}
              suggest={{ isForecast: "true" }}
            />
          ) : (
            <CreateButton type="expense" />
          )}
        </>
      }
      empty={t("What you pay, once or regularly.")}
    />
  );
}

/** An invoice, or an income without one, such as what is planned. A phone has room for one button. */
function CreateIncome() {
  const [type, setType] = useState<"income" | "invoice">();
  return (
    <>
      <div className="flex gap-2 max-sm:hidden">
        <Button size="sm" variant="outline" onClick={() => setType("income")}>
          <PlusIcon data-icon="inline-start" />
          {newNameOf("income")}
        </Button>
        <Button size="sm" onClick={() => setType("invoice")}>
          <PlusIcon data-icon="inline-start" />
          {newNameOf("invoice")}
        </Button>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" className="sm:hidden" />}>
          <PlusIcon data-icon="inline-start" />
          {t("New")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          {(["invoice", "income"] as const).map((each) => {
            const Icon = typeIcons[each] ?? PlusIcon;
            return (
              <DropdownMenuItem key={each} onClick={() => setType(each)}>
                <Icon />
                {newNameOf(each)}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {type && (
        <CreateDialog
          key={type}
          type={type}
          open
          onOpenChange={() => setType(undefined)}
          onCreated={type === "invoice" ? openInvoice : undefined}
        />
      )}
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
    regular: t("No regular income yet."),
    forecast: "",
    invoices: t("No invoices yet."),
  },
  expense: {
    "": t("Everything is paid."),
    done: t("Nothing has been paid yet."),
    regular: t("No regular expenses yet."),
    forecast: t("No forecasts yet. A bill takes the place of its forecast."),
    invoices: "",
  },
};
