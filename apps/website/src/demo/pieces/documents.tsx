import type { LocalEntity } from "@unite/sync";
import { DocumentTable } from "@/components/document-table";
import { useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { arrange } from "@/lib/lists";
import { Stage } from "../stage";

export default function DocumentsPiece() {
  return (
    <Stage>
      <Documents />
    </Stage>
  );
}

function Documents() {
  const all = useList("document") as readonly LocalEntity[];
  const rows = arrange("document", all, { view: "", only: "", find: "" }, useToday());
  return (
    <div className="h-full overflow-auto p-4">
      <DocumentTable
        entities={rows.map(({ entity }) => entity)}
        depths={new Map(rows.map(({ entity, depth }) => [entity.id, depth]))}
        search=""
      />
    </div>
  );
}
