import { Person } from "@/components/presence";
import { Thread } from "@/components/thread";
import { useConversations } from "@/hooks/use-conversations";
import { Stage, useLandmarks } from "../stage";

/** A group to write to. Mia answers the first message, see `colleagues.ts`. */
export default function MessagesPiece() {
  return (
    <Stage>
      <Group />
    </Stage>
  );
}

function Group() {
  const { conversation: id } = useLandmarks();
  const conversation = useConversations().find((each) => each.id === id);
  if (!conversation) {
    return <p className="p-6 text-muted-foreground text-sm">You have left this conversation.</p>;
  }
  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b px-4 sm:px-8">
        <span className="mr-auto font-medium">{conversation.title}</span>
        <ul aria-label="Taking part" className="flex gap-1.5">
          {conversation.people.map((actor) => (
            <li key={actor.id} className="flex">
              <Person actor={actor} size="default" />
            </li>
          ))}
        </ul>
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-4 sm:px-8 *:min-h-0">
        <Thread conversation={conversation} />
      </div>
    </div>
  );
}
