import { LineItems } from "@/components/line-items";
import { Stage, useLandmarks } from "../stage";

export default function ProposalPiece() {
  const { proposal } = useLandmarks();
  return (
    <Stage>
      <div className="h-full overflow-auto p-4 sm:p-6">
        <LineItems proposalId={proposal} />
      </div>
    </Stage>
  );
}
