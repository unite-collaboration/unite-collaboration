import { isForecast } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, ReceiptTextIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type MoneyGroup,
  type MoneyRow,
  type MoneyView,
  nextDateOf,
  useReplacedDates,
} from "@/hooks/use-money-list";
import { useMoney } from "@/hooks/use-settings";
import { useSteady } from "@/hooks/use-steady";
import { useClient, useEntity } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { textTones } from "@/lib/choices";
import { opensLink } from "@/lib/click";
import { shortDay } from "@/lib/fields";
import {
  canBePaid,
  isInvoice,
  isMovement,
  type Movement,
  markAsPaid,
  standingOf,
  standingOfForecast,
} from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Live, Visitors } from "./presence";
import { RecordIcon, RecordTitle } from "./record-badge";
import { SingleDateDialog } from "./single-date-dialog";
import { TableFrame } from "./table-frame";

/** Invoices and other money in one list, by when it is due or came. Each part says what it adds up to. */
export function MoneyList({ groups, view }: { groups: readonly MoneyGroup[]; view: MoneyView }) {
  return (
    <div className="flex flex-col gap-2">
      <TableFrame className="@container text-sm">
        {groups.map((group) => (
          <Group key={group.id} group={group} view={view} />
        ))}
      </TableFrame>
      <p className="px-1 text-muted-foreground text-xs">{t("Without VAT")}</p>
    </div>
  );
}

function Group({
  group: { title, isLate, rows, sum },
  view,
}: {
  group: MoneyGroup;
  view: MoneyView;
}) {
  const money = useMoney();
  const { shown, hidden, showMore } = useSteady(rows.map(({ entity }) => entity as LocalEntity));
  const amounts = new Map(rows.map((row) => [row.entity.id, row]));
  return (
    <section aria-label={title} className="not-first:border-t">
      <h2
        className={cn(
          "flex min-h-9 flex-wrap items-center gap-x-2 border-b bg-muted/60 px-4 font-medium text-muted-foreground text-xs",
          isLate && "text-tone-red",
        )}
      >
        {title}
        <span className="font-normal text-muted-foreground tabular-nums">{rows.length}</span>
        <span className="ml-auto text-foreground text-sm tabular-nums">{money(sum)}</span>
      </h2>
      <ul className="divide-y">
        {shown.map(({ id }) => {
          const row = amounts.get(id);
          return row && <Row key={id} row={row} view={view} />;
        })}
      </ul>
      {hidden > 0 && (
        <Button variant="ghost" size="sm" className="m-1" onClick={showMore}>
          {t("Show more ({n})", { n: hidden })}
        </Button>
      )}
    </section>
  );
}

function Row({ row: { entity, amount, day }, view }: { row: MoneyRow; view: MoneyView }) {
  const client = useClient();
  const money = useMoney();
  const today = useToday();
  const { companyId, contactId } = entity.data;
  const who = useEntity(companyId ?? contactId ?? undefined);
  const category = useEntity(entity.data.categoryId ?? undefined, "category");
  const isPassedOn = category?.data.isPassedOn;
  const record = entity as LocalEntity;
  const number = isInvoice(entity) ? entity.data.number : null;
  const about = [number, who && titleOf(who), category && titleOf(category)].filter(Boolean);
  const canPay = canBePaid(record) && view !== "done";
  const isGuess = isMovement(entity) && isForecast(entity.data);
  const title = titleOf(entity) || t("Untitled");
  return (
    <li
      data-record={entity.id}
      {...opensLink}
      className="group/row flex cursor-pointer @max-3xs:flex-wrap items-center gap-3 px-4 py-2 transition-colors hover:bg-muted/50"
    >
      <RecordIcon entity={record} className="self-start translate-y-0.5" />
      <span className="grid min-w-0 flex-1 @max-3xs:basis-3/4 @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_11rem] items-center gap-x-4 gap-y-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <a
            href={hrefOf(record)}
            className="wrap-anywhere min-w-0 font-medium group-hover/row:underline"
          >
            <Live id={entity.id} field="title">
              <RecordTitle entity={record} />
            </Live>
          </a>
          <Visitors id={entity.id} />
        </span>
        <span className="truncate text-muted-foreground empty:hidden @max-2xl:text-xs">
          {about.join(" · ")}
        </span>
        <Standing entity={entity} day={day} view={view} today={today} />
      </span>
      <span
        className={cn(
          "shrink-0 @max-3xs:grow self-start text-right font-medium tabular-nums @2xl:w-28 @2xl:self-center",
          isPassedOn && "font-normal text-muted-foreground",
        )}
        title={isPassedOn ? t("Not in the sum") : undefined}
      >
        {isGuess ? t("about {amount}", { amount: money(amount) }) : money(amount)}
      </span>
      {view === "forecast" && isMovement(entity) ? (
        <EnterBill forecast={entity} on={day} />
      ) : canPay ? (
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          aria-label={t("Mark “{title}” as paid", { title })}
          title={t("Mark as paid")}
          onClick={() => void markAsPaid(client, record)}
        >
          <CheckIcon />
        </Button>
      ) : (
        ["", "invoices"].includes(view) && <span className="w-8 shrink-0" />
      )}
    </li>
  );
}

/** The bill has come: it takes the place of this forecast, or of this one date. */
function EnterBill({ forecast, on }: { forecast: Movement; on: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const label = t("Enter the bill for “{title}”", { title: titleOf(forecast) || t("Untitled") });
  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className="size-8"
        aria-label={label}
        title={t("Enter bill")}
        onClick={() => setIsOpen(true)}
      >
        <ReceiptTextIcon />
      </Button>
      <SingleDateDialog entity={forecast} on={on} open={isOpen} onOpenChange={setIsOpen} />
    </>
  );
}

interface StandingProps {
  entity: MoneyRow["entity"];
  day: string;
  view: MoneyView;
  today: string;
}

function Standing({ entity, day, view, today }: StandingProps) {
  const replaced = useReplacedDates(isMovement(entity) ? entity.type : "income");
  if (view === "regular" && isMovement(entity)) {
    const next = nextDateOf(entity, replaced, today);
    if (!next) return null;
    if (isForecast(entity.data)) {
      const { text, tone } = standingOfForecast(next, today);
      return <span className={cn("@max-2xl:text-xs", textTones[tone])}>{text}</span>;
    }
    const isLate = next < today;
    return (
      <span className={cn("text-muted-foreground @max-2xl:text-xs", isLate && "text-tone-red")}>
        {isLate
          ? t("Open since {day}", { day: shortDay(next) })
          : t("Next {day}", { day: shortDay(next) })}
      </span>
    );
  }
  const { text, tone } =
    view === "forecast" ? standingOfForecast(day, today) : standingOf(entity, today);
  return <span className={cn("@max-2xl:text-xs", textTones[tone])}>{text}</span>;
}
