import BalanceChart from "@/components/balance-chart";
import { useForecast } from "@/hooks/use-forecast";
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
  const { weeks, lowest } = useForecast(WEEKS);
  return (
    <div className="h-full overflow-hidden py-2 sm:px-2 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:shadow-none [&_[data-slot=card]]:ring-0">
      <BalanceChart weeks={weeks} lowest={lowest} />
    </div>
  );
}
