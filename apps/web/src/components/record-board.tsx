import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { useChange } from "@/hooks/use-change";
import { addWorth, useDescribeWorth, useWorth, type Worth } from "@/hooks/use-worth";
import { lookOf } from "@/lib/choices";
import { fieldOf, nameOfOption } from "@/lib/fields";
import { newNameOf } from "@/lib/links";
import { boardOf } from "@/lib/lists";
import { Board } from "./board";
import { CreateDialog } from "./create-record";

interface RecordBoardProps {
  type: EntityType;
  entities: readonly LocalEntity[];
  search?: string;
}

/** How far each record is, and what every step is worth. */
export function RecordBoard({ type, entities, search = "" }: RecordBoardProps) {
  const [addingTo, setAddingTo] = useState<string>();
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
    <>
      <Board
        columns={columns}
        details={board.details}
        search={search}
        onMove={(id, option) => change({ id, type }, { [board.by]: option })}
        addLabel={newNameOf(type)}
        // Only a title would say too little: who it is for and what it is worth is what these are about.
        onCreate={setAddingTo}
      />
      {addingTo && (
        <CreateDialog
          type={type}
          preset={{ [board.by]: addingTo }}
          open
          onOpenChange={() => setAddingTo(undefined)}
        />
      )}
    </>
  );
}

const read = (data: LocalEntity["data"], field: string) =>
  (data as unknown as Record<string, unknown>)[field];
