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
import { cn } from "@/lib/utils";
import { FieldInput } from "./field-input";
import { Section } from "./section";
import { type Drop, SortableRow, SortableRows } from "./sortable-rows";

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
      title="Line items"
      note={proposal?.data.number && `Proposal ${proposal.data.number}`}
      action={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void client.create("line_item", { proposalId, title: "New item" })}
        >
          <PlusIcon data-icon="inline-start" />
          Add item
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-muted-foreground">Nothing is offered yet.</p>
      ) : (
        <SortableRows ids={shown.map(({ id }) => id)} onDrop={(drop) => void move(drop)}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <span className="sr-only">Move</span>
                </TableHead>
                {columns.map(({ name, label }) => (
                  <TableHead key={name}>{label}</TableHead>
                ))}
                <TableHead>
                  <span className="sr-only">Remove</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((item) => (
                <LineItem key={item.id} item={item as LocalEntity} />
              ))}
            </TableBody>
          </Table>
        </SortableRows>
      )}
      {items.length > 0 && (
        <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-10 gap-y-1.5 px-2 text-right tabular-nums">
          {sums.map(([label, amount]) => (
            <div
              key={label}
              className={cn("contents", label === "Total" && "font-semibold *:pt-1.5")}
            >
              <dt className={cn(label !== "Total" && "text-muted-foreground")}>{label}</dt>
              <dd>{money(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}

const description = fieldOf("line_item", "description");

/** One thing that is offered. What it includes can be written below its title. */
function LineItem({ item }: { item: LocalEntity }) {
  const client = useClient();
  const { title, description: text } = item.data as EntityDataByType["line_item"];
  const [isDescribed, setIsDescribed] = useState(false);
  return (
    <SortableRow id={item.id} name={title}>
      {columns.map((field) => (
        <TableCell
          key={field.name}
          className={cn("align-top", field.name === "title" ? "w-1/2 min-w-48" : "min-w-24")}
        >
          <FieldInput entity={item} field={field} />
          {field.name === "title" && description && (text || isDescribed) && (
            <FieldInput
              entity={item}
              field={description}
              className="mt-2 min-h-9 whitespace-pre-wrap"
            />
          )}
        </TableCell>
      ))}
      <TableCell className="align-top">
        <div className="flex">
          {!text && !isDescribed && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Describe ${title}`}
              onClick={() => setIsDescribed(true)}
            >
              <TextIcon />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${title}`}
            onClick={() => void client.delete("line_item", item.id)}
          >
            <XIcon />
          </Button>
        </div>
      </TableCell>
    </SortableRow>
  );
}
