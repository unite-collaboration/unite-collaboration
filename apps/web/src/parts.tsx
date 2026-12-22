import { comparePositions, totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActorOptions, FieldInput, LinkOptions } from "./field";
import { fieldOf, formatMoney } from "./fields";
import { titleOf } from "./links";
import { useClient, useEntity, useList, useSync } from "./use-sync";

const columns = ["title", "quantity", "unit", "unitPrice", "taxRate"];

/** What is offered and for how much. Each cell is edited live. */
export function LineItems({ proposalId }: { proposalId: string }) {
  const client = useClient();
  const items = useList("line_item")
    .filter(({ data }) => data.proposalId === proposalId)
    .sort(comparePositions);
  const discount = (useEntity(proposalId) as LocalEntity<"proposal"> | undefined)?.data.discount;
  const { net, tax, gross } = totalOf(
    items.map(({ data }) => data),
    discount,
  );
  const add = () => void client.create("line_item", { proposalId, title: "New item" });

  return (
    <section aria-label="Line items" className="grid gap-2 overflow-x-auto text-sm">
      <h2 className="font-medium">Line items</h2>
      <table className="empty:hidden">
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              {columns.map((name) => {
                const field = fieldOf("line_item", name);
                return (
                  <td key={name} className={name === "title" ? "w-1/2 p-1" : "min-w-20 p-1"}>
                    {field && <FieldInput entity={item} field={field} />}
                  </td>
                );
              })}
              <td>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${item.data.title}`}
                  onClick={() => void client.delete("line_item", item.id)}
                >
                  <XIcon />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" onClick={add}>
          Add item
        </Button>
        <p className="ml-auto tabular-nums">
          Net {formatMoney(net)}, tax {formatMoney(tax)},{" "}
          <strong>total {formatMoney(gross)}</strong>
        </p>
      </div>
    </section>
  );
}

export function Attendees({ meetingId }: { meetingId: string }) {
  const client = useSync();
  const attendees = client.list("attendee").filter(({ data }) => data.meetingId === meetingId);
  const nameOf = (actorId: string | null, contactId: string | null) =>
    client.actors.find(({ id }) => id === actorId)?.name ?? titleOf(client.get(contactId ?? ""));

  function add(id: string) {
    const isActor = client.actors.some((actor) => actor.id === id);
    const isKnown = attendees.some(({ data }) => data.actorId === id || data.contactId === id);
    if (!id || isKnown) return;
    const who = isActor ? { actorId: id } : { contactId: id };
    void client.create("attendee", { meetingId, ...who });
  }

  return (
    <section aria-label="Attendees" className="flex flex-wrap items-center gap-2 text-sm">
      <h2 className="w-full font-medium">Attendees</h2>
      {attendees.map(({ id, data }) => (
        <span key={id} className="flex items-center gap-1 rounded-full bg-muted px-3 py-1">
          {nameOf(data.actorId, data.contactId)}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove ${nameOf(data.actorId, data.contactId)}`}
            onClick={() => void client.delete("attendee", id)}
          >
            <XIcon />
          </Button>
        </span>
      ))}
      <NativeSelect
        size="sm"
        aria-label="Add attendee"
        value=""
        onChange={(event) => add(event.target.value)}
      >
        <NativeSelectOption value="">Add…</NativeSelectOption>
        <ActorOptions />
        <LinkOptions types={["contact"]} />
      </NativeSelect>
    </section>
  );
}
