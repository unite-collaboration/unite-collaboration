import { billingOf, comparePositions, totalOf } from "@unite/contracts";
import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { fieldOf } from "../fields";
import { useMoney } from "../use-settings";
import { useClient, useEntity, useList } from "../use-sync";
import { FieldInput } from "./field-input";
import { Section } from "./section";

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
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map(({ name, label }) => (
                <TableHead key={name}>{label}</TableHead>
              ))}
              <TableHead>
                <span className="sr-only">Remove</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                {columns.map((field) => (
                  <TableCell
                    key={field.name}
                    className={field.name === "title" ? "w-1/2 min-w-48" : "min-w-24"}
                  >
                    <FieldInput entity={item} field={field} />
                  </TableCell>
                ))}
                <TableCell>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${item.data.title}`}
                    onClick={() => void client.delete("line_item", item.id)}
                  >
                    <XIcon />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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
