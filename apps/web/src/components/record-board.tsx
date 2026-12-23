import { type CreateData, type EntityType, entityDefinitions } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useChange } from "@/hooks/use-change";
import { useClient } from "@/hooks/use-sync";
import { addWorth, useDescribeWorth, useWorth, type Worth } from "@/hooks/use-worth";
import { lookOf } from "@/lib/choices";
import { fieldOf, nameOfOption, titleFieldOf } from "@/lib/fields";
import { newNameOf } from "@/lib/links";
import { boardOf } from "@/lib/lists";
import { Board } from "./board";

interface RecordBoardProps {
  type: EntityType;
  entities: readonly LocalEntity[];
  search?: string;
}

/** How far each record is, and what every step is worth. */
export function RecordBoard({ type, entities, search = "" }: RecordBoardProps) {
  const client = useClient();
  const change = useChange();
  const describeWorth = useDescribeWorth();
  const worthOf = useWorth(type);
  const board = boardOf(type);
  const step = fieldOf(type, board?.by ?? "");
  if (!board || step?.kind !== "choice") return null;
  const columns = step.options.map((option) => {
    const inside = entities.filter(({ data }) => read(data, board.by) === option);
    const sum = inside.reduce<Worth>((total, entity) => addWorth(total, worthOf(entity)), {});
    return {
      id: option,
      title: nameOfOption(option),
      entities: inside,
      note: describeWorth(sum, 0) || undefined,
      look: lookOf(board.by, option),
    };
  });
  return (
    <Board
      columns={columns}
      details={board.details}
      search={search}
      onMove={(id, option) => change({ id, type }, { [board.by]: option })}
      addLabel={newNameOf(type)}
      onAdd={async (title, option) => {
        const name = titleFieldOf(type)?.name ?? "title";
        const id = await client.create(type, {
          [name]: title,
        } as unknown as CreateData<EntityType>);
        // A step of its own, because some ask for something: why it was lost, for example.
        const { defaults } = entityDefinitions[type];
        if ((defaults as Record<string, unknown>)[board.by] !== option) {
          await change({ id, type }, { [board.by]: option });
        }
      }}
    />
  );
}

const read = (data: LocalEntity["data"], field: string) =>
  (data as unknown as Record<string, unknown>)[field];
