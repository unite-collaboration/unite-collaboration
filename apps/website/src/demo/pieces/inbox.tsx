import { InboxIcon } from "lucide-react";
import { NewsList } from "@/components/news-list";
import { Nothing } from "@/components/nothing";
import { useInbox } from "@/hooks/use-inbox";
import { Stage } from "../stage";

export default function InboxPiece() {
  return (
    <Stage>
      <Inbox />
    </Stage>
  );
}

function Inbox() {
  const { items } = useInbox();
  return (
    <div className="flex h-full flex-col overflow-auto px-4 py-2 sm:p-5">
      {items.length === 0 && (
        <Nothing icon={InboxIcon} title="Nothing new">
          Here you find out when somebody mentions you, assigns you a task or answers you.
        </Nothing>
      )}
      <NewsList items={items} />
    </div>
  );
}
