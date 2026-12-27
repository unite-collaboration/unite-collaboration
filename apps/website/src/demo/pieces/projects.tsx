import type { LocalEntity } from "@unite/sync";
import { ProjectCards } from "@/components/project-cards";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { arrange } from "@/lib/lists";
import { Stage } from "../stage";

export default function ProjectsPiece() {
  return (
    <Stage>
      <Projects />
    </Stage>
  );
}

function Projects() {
  const today = useToday();
  const all = useList("project") as readonly LocalEntity[];
  const shown = arrange("project", all, { view: "", only: "", find: "" }, today);
  return (
    <div className="flex h-full flex-col p-4">
      <ProjectCards projects={shown.map(({ entity }) => entity)} />
    </div>
  );
}
