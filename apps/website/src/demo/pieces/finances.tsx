import { Coverage } from "@/components/coverage";
import { MoneyList } from "@/components/money-list";
import OutlookChart from "@/components/outlook-chart";
import { useMoneyList } from "@/hooks/use-money-list";
import { useOutlook } from "@/hooks/use-outlook";
import { Stage } from "../stage";

const Covered = () => <Coverage finances={useOutlook("next")} />;

/** Whether what comes in is enough. It follows what somebody changes next to it. */
export const CoveragePiece = () => (
  <Stage>
    <div className="[&>section]:border-0 [&>section]:bg-transparent">
      <Covered />
    </div>
  </Stage>
);

const Months = () => <OutlookChart months={useOutlook("next").months} />;

export const MonthsPiece = () => (
  <Stage>
    <div className="px-2 pb-4 sm:px-5">
      <Months />
    </div>
  </Stage>
);

function Income() {
  const { groups } = useMoneyList("income", "", { category: "", find: "" });
  return <MoneyList groups={groups} view="" />;
}

export const IncomePiece = () => (
  <Stage>
    <div className="h-full overflow-auto p-4">
      <Income />
    </div>
  </Stage>
);
