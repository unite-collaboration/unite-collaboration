import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { RecordBoard } from "@/components/record-board";
import { RecordTable } from "@/components/record-table";
import { Toolbar, Views } from "@/components/toolbar";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { arrange, viewsOf } from "@/lib/lists";
import { Stage } from "../stage";

export default function ProjectsPiece() {
  return (
    <Stage>
      <Projects />
    </Stage>
  );
}

function Projects() {
  const [view, setView] = useState("");
  const all = useList("project") as readonly LocalEntity[];
  const rows = arrange("project", all, { view, only: "", find: "" }, useToday());
  const entities = rows.map(({ entity }) => entity);
  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <Toolbar>
        <Views views={viewsOf("project")} current={view} onChange={setView} />
      </Toolbar>
      {view === "" ? (
        <RecordBoard type="project" entities={entities} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <RecordTable type="project" entities={entities} />
        </div>
      )}
    </div>
  );
}
