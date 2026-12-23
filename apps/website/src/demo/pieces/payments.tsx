import type { LocalEntity } from "@unite/sync";
import { RecordTable } from "@/components/record-table";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { arrange } from "@/lib/lists";
import { Stage } from "../stage";

export default function PaymentsPiece() {
  return (
    <Stage>
      <Payments />
    </Stage>
  );
}

function Payments() {
  const all = useList("payment") as readonly LocalEntity[];
  const rows = arrange("payment", all, { view: "", only: "", find: "" }, useToday());
  return (
    <div className="h-full overflow-auto p-4">
      <RecordTable
        type="payment"
        columns={["dueOn", "amount"]}
        entities={rows.map(({ entity }) => entity)}
      />
    </div>
  );
}
