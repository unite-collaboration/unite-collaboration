import type { CreateData, EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { type FormEvent, memo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { describeValue, type Field, fieldsOf } from "./fields";
import { hrefOf, titleOf, typeNames } from "./links";
import { Live, Visitors } from "./presence";
import { useClient, useList } from "./use-sync";

const MAX_COLUMNS = 5;

/** All records of a type in a table. Shows live who is changing what, like every other view. */
export function RecordList({ type }: { type: EntityType }) {
  const client = useClient();
  const entities = (useList(type) as readonly LocalEntity[]).toSorted((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const [title, ...others] = fieldsOf(type).filter(({ kind }) => kind !== "long text");
  const columns = others.slice(0, MAX_COLUMNS);
  const name = typeNames[type].toLowerCase();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("title")).trim();
    if (!text || !title) return;
    const today = new Date().toISOString().slice(0, 10);
    const required = type === "payment" ? { direction: "in", amount: 0, dueOn: today } : {};
    const data = { [title.name]: text, ...required } as unknown as CreateData<EntityType>;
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
      <div className="overflow-x-auto">
        <table aria-label={typeNames[type]} className="w-full text-left">
          <thead className="text-muted-foreground text-xs">
            <tr>
              <th className="p-2 font-normal">{title?.label}</th>
              {columns.map(({ name, label }) => (
                <th key={name} className="p-2 font-normal">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entities.map((entity) => (
              <Row
                key={entity.id}
                entity={entity}
                columns={columns}
                titleField={title?.name ?? ""}
              />
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

interface RowProps {
  entity: LocalEntity;
  columns: Field[];
  titleField: string;
}

const Row = memo(function Row({ entity, columns, titleField }: RowProps) {
  const client = useClient();
  const values = entity.data as unknown as Record<string, unknown>;
  return (
    <tr className="border-t">
      <td className="p-2">
        <a href={hrefOf(entity)} className="font-medium hover:underline">
          <Live id={entity.id} field={titleField}>
            {titleOf(entity)}
          </Live>
        </a>{" "}
        <Visitors id={entity.id} />
      </td>
      {columns.map((field) => (
        <td key={field.name} className="p-2">
          <Live id={entity.id} field={field.name}>
            {describeValue(client, field, values[field.name]) || "–"}
          </Live>
        </td>
      ))}
    </tr>
  );
});
