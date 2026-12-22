import { type CreateData, type EntityType, outlineOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fieldsOf } from "./fields";
import { hrefOf, typeNames } from "./links";
import { RecordTable } from "./record-table";
import { useClient, useList } from "./use-sync";
import { today } from "./use-today";

/** What cannot be left out besides the title. */
function requiredFor(type: EntityType) {
  if (type === "payment") return { direction: "in", amount: 0, dueOn: today() };
  if (type !== "recurring_payment") return {};
  return { direction: "out", amount: 0, rhythm: "monthly", startsOn: today() };
}

/** All records of a type, newest first. Documents have an order of their own. */
export function RecordList({ type }: { type: EntityType }) {
  const client = useClient();
  const all = useList(type) as readonly LocalEntity[];
  const outline =
    type === "document" ? outlineOf(all as readonly LocalEntity<"document">[]) : undefined;
  const entities =
    outline?.map(({ item }) => item) ??
    all.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  const depths = outline && new Map(outline.map(({ item, depth }) => [item.id, depth]));
  const [title] = fieldsOf(type);
  const name = typeNames[type].toLowerCase();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("title")).trim();
    if (!text || !title) return;
    const data = { [title.name]: text, ...requiredFor(type) } as unknown as CreateData<EntityType>;
    location.hash = hrefOf({ type, id: await client.create(type, data) });
  }

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-4 p-4 text-sm">
      <form onSubmit={create} className="flex gap-2">
        <Input
          name="title"
          aria-label={`Title of the new ${name}`}
          placeholder={`New ${name}`}
          maxLength={500}
        />
        <Button type="submit">Create</Button>
      </form>
      <RecordTable type={type} entities={entities} depths={depths} />
    </main>
  );
}
