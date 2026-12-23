import { Thread } from "@/components/thread";
import { useConversations } from "@/hooks/use-conversations";
import { Stage, useLandmarks } from "../stage";

export default function MessagesPiece() {
  return (
    <Stage>
      <Conversation />
    </Stage>
  );
}

function Conversation() {
  const { conversation: id } = useLandmarks();
  const conversation = useConversations().find((each) => each.id === id);
  return (
    <div className="flex h-full p-4 sm:p-6">
      {conversation && <Thread conversation={conversation} />}
    </div>
  );
}
