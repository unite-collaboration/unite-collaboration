import type { LocalEntity } from "@unite/sync";
import { CheckIcon } from "lucide-react";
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
import { nameOfOption, shortDay } from "@/lib/fields";
import { canBePaid, isInvoice, isMovement, markAsPaid, standingOf } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { Live, Visitors } from "./presence";
import { RecordIcon, RecordTitle } from "./record-badge";
import { TableFrame } from "./table-frame";

/** Invoices and other money in one list, by when it is due or came. Each part says what it adds up to. */
export function MoneyList({ groups, view }: { groups: readonly MoneyGroup[]; view: MoneyView }) {
  return (
    <TableFrame className="@container text-sm">
      {groups.map((group) => (
        <Group key={group.id} group={group} view={view} />
      ))}
    </TableFrame>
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

function Row({ row: { entity, amount }, view }: { row: MoneyRow; view: MoneyView }) {
  const client = useClient();
  const money = useMoney();
  const today = useToday();
  const { companyId, contactId } = entity.data;
  const who = useEntity(companyId ?? contactId ?? undefined);
  const record = entity as LocalEntity;
  const number = isInvoice(entity) ? entity.data.number : null;
  const about = [
    number,
    who && titleOf(who),
    isMovement(entity) && entity.data.category && nameOfOption(entity.data.category),
  ].filter(Boolean);
  const canPay = canBePaid(record) && view !== "done";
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
        <Standing entity={entity} view={view} today={today} />
      </span>
      <span className="shrink-0 @max-3xs:grow self-start text-right font-medium tabular-nums @2xl:w-28 @2xl:self-center">
        {money(amount)}
      </span>
      {canPay ? (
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

interface StandingProps {
  entity: MoneyRow["entity"];
  view: MoneyView;
  today: string;
}

function Standing({ entity, view, today }: StandingProps) {
  const replaced = useReplacedDates(isMovement(entity) ? entity.type : "income");
  if (view === "regular" && isMovement(entity)) {
    const next = nextDateOf(entity, replaced, today);
    if (!next) return null;
    const isLate = next < today;
    return (
      <span className={cn("text-muted-foreground @max-2xl:text-xs", isLate && "text-tone-red")}>
        {isLate
          ? t("Open since {day}", { day: shortDay(next) })
          : t("Next {day}", { day: shortDay(next) })}
      </span>
    );
  }
  const { text, tone } = standingOf(entity, today);
  return <span className={cn("@max-2xl:text-xs", textTones[tone])}>{text}</span>;
}
