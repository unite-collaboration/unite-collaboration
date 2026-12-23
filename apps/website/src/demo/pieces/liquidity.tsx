import type { LocalEntity } from "@unite/sync";
import BalanceChart from "@/components/balance-chart";
import { LiquidityFigures } from "@/components/liquidity-figures";
import { RecordTable } from "@/components/record-table";
import { useForecast } from "@/hooks/use-forecast";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { arrange } from "@/lib/lists";
import { Stage } from "../stage";

const WEEKS = 13;

export default function LiquidityPiece() {
  return (
    <Stage>
      <Liquidity />
    </Stage>
  );
}

function Liquidity() {
  const { weeks } = useForecast(WEEKS);
  const all = useList("payment") as readonly LocalEntity[];
  const rows = arrange("payment", all, { view: "", only: "", find: "" }, useToday());
  return (
    <div className="@container flex h-full flex-col gap-4 overflow-auto p-4 sm:p-6">
      <LiquidityFigures weeks={WEEKS} />
      <div className="grid items-start gap-4 @4xl:grid-cols-2">
        <BalanceChart weeks={weeks} />
        <RecordTable
          type="payment"
          columns={["direction", "dueOn", "amount"]}
          entities={rows.map(({ entity }) => entity)}
        />
      </div>
    </div>
  );
}
