import { arrayMove } from "@dnd-kit/sortable";
import { billingOf, comparePositions, type EntityDataByType, totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PlusIcon, TextIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMoney } from "@/hooks/use-settings";
import { useClient, useEntity, useList } from "@/hooks/use-sync";
import { fieldOf } from "@/lib/fields";
import { t, translate } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { FieldInput } from "./field-input";
import { LongLine } from "./long-line";
import { Mark } from "./presence";
import { QuietInput } from "./quiet-input";
import { Section } from "./section";
import { type Drop, SortableRow, SortableRows } from "./sortable-rows";
import { TableFrame } from "./table-frame";

const columns = ["title", "quantity", "unit", "unitPrice", "taxRate"].flatMap(
  (name) => fieldOf("line_item", name) ?? [],
);

/** What is offered and for how much. Each cell is edited live. */
export function LineItems({ proposalId }: { proposalId: string }) {
  const client = useClient();
  const money = useMoney();
  const proposal = useEntity(proposalId, "proposal");
  const items = useList("line_item")
    .filter(({ data }) => data.proposalId === proposalId)
    .sort(comparePositions);
  /** Shown at once, until it has been stored. */
  const [held, setHeld] = useState<string[]>();
  const shown = held ? held.flatMap((id) => items.find((item) => item.id === id) ?? []) : items;
  const payments = useList("payment").filter(({ data }) => data.proposalId === proposalId);
  const { discount, net, tax, gross } = totalOf(
    items.map(({ data }) => data),
    proposal?.data.discount,
  );
  const billing = billingOf(
    gross,
    payments.map(({ data }) => data),
  );
  const sums = [
    ...(discount ? [["Discount", -discount] as const] : []),
    ["Net", net] as const,
    ["Tax", tax] as const,
    ["Total", gross] as const,
    ...(payments.length
      ? [
          ["Paid", billing.paid] as const,
          ["Planned", billing.planned] as const,
          ["Not planned yet", billing.unplanned] as const,
        ]
      : []),
  ];

  async function move({ id, overId }: Drop) {
    const ids = items.map((item) => item.id);
    const order = arrayMove(ids, ids.indexOf(id), ids.indexOf(overId));
    setHeld(order);
    const afterId = order[order.indexOf(id) - 1] ?? null;
    await client.move("line_item", id, afterId, items).finally(() => setHeld(undefined));
  }

  return (
    <Section
      title={t("Line items")}
      note={proposal?.data.number && t("Proposal {number}", { number: proposal.data.number })}
      action={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void client.create("line_item", { proposalId, title: t("New item") })}
        >
          <PlusIcon data-icon="inline-start" />
          {t("Add item")}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-muted-foreground">{t("Nothing is offered yet.")}</p>
      ) : (
        <SortableRows ids={shown.map(({ id }) => id)} onDrop={(drop) => void move(drop)}>
          {/* Where a row does not fit, the numbers are below the title. */}
          <div className="@container">
            <TableFrame>
              <Table className="@max-lg:block">
                <TableHeader className="@max-lg:sr-only">
                  <TableRow>
                    <TableHead className="w-8">
                      <span className="sr-only">{t("Move")}</span>
                    </TableHead>
                    {columns.map(({ name, label }) => (
                      <TableHead key={name} className="pr-0 text-muted-foreground">
                        {label}
                      </TableHead>
                    ))}
                    <TableHead>
                      <span className="sr-only">{t("Remove")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="@max-lg:block">
                  {shown.map((item) => (
                    <LineItem key={item.id} item={item as LocalEntity} />
                  ))}
                </TableBody>
              </Table>
            </TableFrame>
          </div>
        </SortableRows>
      )}
      {items.length > 0 && (
        <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-10 gap-y-1.5 px-2 text-right tabular-nums">
          {sums.map(([label, amount]) => (
            <div
              key={label}
              className={cn("contents", label === "Total" && "font-semibold *:pt-1.5")}
            >
              <dt className={cn(label !== "Total" && "text-muted-foreground")}>
                {translate(label)}
              </dt>
              <dd>{money(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}

const placeOf: Record<string, string> = {
  title: "w-2/5 min-w-40 @max-lg:col-span-3 @max-lg:w-auto",
  quantity: "min-w-16 @max-lg:col-start-2",
  unit: "min-w-20",
  unitPrice: "min-w-28",
  taxRate: "min-w-16",
};

const description = fieldOf("line_item", "description");

/** One thing that is offered. What it includes can be written below its title. */
function LineItem({ item }: { item: LocalEntity }) {
  const client = useClient();
  const { title, description: text } = item.data as EntityDataByType["line_item"];
  const [isDescribed, setIsDescribed] = useState(false);
  return (
    <SortableRow
      id={item.id}
      name={title}
      className="@max-lg:grid @max-lg:grid-cols-[2.75rem_3fr_4fr_5fr_4.5rem] @max-lg:py-1.5"
    >
      {columns.map((field) => (
        <TableCell
          key={field.name}
          className={cn(
            "px-1 py-1.5 align-top",
            "@max-lg:min-w-0 @max-lg:py-0.5",
            placeOf[field.name],
          )}
        >
          {field.name === "title" ? (
            <LongLine
              entity={item}
              field={field}
              className="min-h-9 px-2 py-1.5 hover:bg-muted dark:bg-transparent dark:hover:bg-muted"
            />
          ) : (
            <QuietInput entity={item} field={field} />
          )}
          {field.name === "title" && description && (text || isDescribed) && (
            <div className="relative">
              <FieldInput
                entity={item}
                field={description}
                placeholder={t("What it includes")}
                className="min-h-9 whitespace-pre-wrap rounded-lg border-transparent bg-transparent px-2 py-1 text-muted-foreground hover:bg-muted dark:bg-transparent"
              />
              <Mark id={item.id} field={description.name} />
            </div>
          )}
        </TableCell>
      ))}
      <TableCell className="px-0 py-2 align-top @max-lg:col-start-5 @max-lg:row-start-1 @max-lg:py-1">
        <div className="flex justify-end text-muted-foreground pointer-fine:opacity-0 focus-within:opacity-100 group-hover/row:opacity-100">
          {!text && !isDescribed && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("Describe {title}", { title })}
              onClick={() => setIsDescribed(true)}
            >
              <TextIcon />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("Remove {name}", { name: title })}
            onClick={() => void client.delete("line_item", item.id)}
          >
            <XIcon />
          </Button>
        </div>
      </TableCell>
    </SortableRow>
  );
}
