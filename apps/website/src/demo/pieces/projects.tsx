import type { LocalEntity } from "@unite/sync";
import { RecordBoard } from "@/components/record-board";
import { useList } from "@/hooks/use-sync";
import { Stage } from "../stage";

export default function ProjectsPiece() {
  return (
    <Stage>
      <Projects />
    </Stage>
  );
}

function Projects() {
  const all = useList("project") as readonly LocalEntity[];
  return (
    <div className="flex h-full flex-col p-4">
      <RecordBoard type="project" entities={all} />
    </div>
  );
}
