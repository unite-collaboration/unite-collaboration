import type { LocalEntity } from "@unite/sync";
import { RecordBoard } from "@/components/record-board";
import { useList } from "@/hooks/use-sync";
import { Stage } from "../stage";

export default function PipelinePiece() {
  return (
    <Stage>
      <Pipeline />
    </Stage>
  );
}

function Pipeline() {
  const all = useList("opportunity") as readonly LocalEntity[];
  return (
    <div className="flex h-full flex-col p-4 xl:[&_.grid-flow-col]:auto-cols-fr">
      <RecordBoard type="opportunity" entities={all} />
    </div>
  );
}
