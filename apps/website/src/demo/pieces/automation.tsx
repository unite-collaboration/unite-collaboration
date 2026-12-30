import { AutomationContent } from "@/components/automation-content";
import { StartButton } from "@/components/start-button";
import { useEntity } from "@/hooks/use-sync";
import { hrefOf, titleOf } from "@/lib/links";
import { Stage, useLandmarks } from "../stage";

export default function AutomationPiece() {
  return (
    <Stage>
      <Bills />
    </Stage>
  );
}

function Bills() {
  const automation = useEntity(useLandmarks().automation, "automation");
  if (!automation) {
    return <p className="p-6 text-muted-foreground text-sm">You have deleted this automation.</p>;
  }
  return (
    <div className="h-full overflow-auto p-4 text-sm sm:p-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <a href={hrefOf(automation)} className="font-medium text-base hover:underline">
            {titleOf(automation)}
          </a>
          <StartButton automation={automation} />
        </div>
        <AutomationContent automation={automation} onComment={() => {}} />
      </div>
    </div>
  );
}
