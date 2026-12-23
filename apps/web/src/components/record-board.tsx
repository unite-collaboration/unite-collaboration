import type { CreateData, EntityType, UpdateData } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useMoney } from "@/hooks/use-settings";
import { useClient } from "@/hooks/use-sync";
import { useWorth } from "@/hooks/use-worth";
import { lookOf } from "@/lib/choices";
import { fieldOf, nameOfOption } from "@/lib/fields";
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
  const money = useMoney();
  const worthOf = useWorth(type);
  const board = boardOf(type);
  const step = fieldOf(type, board?.by ?? "");
  if (!board || step?.kind !== "choice") return null;
  const columns = step.options.map((option) => {
    const inside = entities.filter(({ data }) => read(data, board.by) === option);
    const sum = inside.reduce((total, entity) => total + worthOf(entity), 0);
    return {
      id: option,
      title: nameOfOption(option),
      entities: inside,
      note: sum > 0 ? money(sum, 0) : undefined,
      look: lookOf(board.by, option),
    };
  });
  return (
    <Board
      columns={columns}
      details={board.details}
      search={search}
      onMove={(id, option) =>
        client.update(type, id, { [board.by]: option } as UpdateData<EntityType>)
      }
      addLabel={newNameOf(type)}
      onAdd={(title, option) => {
        const name = fieldOf(type, "title") ? "title" : "name";
        const data = { [name]: title, [board.by]: option };
        return client.create(type, data as unknown as CreateData<EntityType>);
      }}
    />
  );
}

const read = (data: LocalEntity["data"], field: string) =>
  (data as unknown as Record<string, unknown>)[field];
