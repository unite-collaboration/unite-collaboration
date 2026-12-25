import { LineItems } from "@/components/line-items";
import { useEntity } from "@/hooks/use-sync";
import { Stage, useLandmarks } from "../stage";

export default function ProposalPiece() {
  const { proposal } = useLandmarks();
  return (
    <Stage>
      <div className="h-full overflow-auto p-4 sm:p-6">
        <Offer id={proposal} />
      </div>
    </Stage>
  );
}

function Offer({ id }: { id: string }) {
  const entity = useEntity(id);
  return entity && <LineItems owner={entity} />;
}
