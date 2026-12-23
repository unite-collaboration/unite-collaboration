import type { LocalEntity } from "@unite/sync";
import { Comments } from "@/components/comments";
import { Visitors } from "@/components/presence";
import { Value } from "@/components/value";
import { useEntity } from "@/hooks/use-sync";
import { fieldOf } from "@/lib/fields";
import { hrefOf, titleOf } from "@/lib/links";
import { Stage, useLandmarks } from "../stage";

export default function CommentsPiece() {
  return (
    <Stage>
      <Discussion />
    </Stage>
  );
}

const fields = ["status", "assigneeId", "dueOn"].flatMap((name) => fieldOf("task", name) ?? []);

function Discussion() {
  const task = useEntity(useLandmarks().discussed, "task");
  if (!task) {
    return <p className="p-6 text-muted-foreground text-sm">You have deleted this task.</p>;
  }
  return (
    <div className="h-full overflow-auto p-4 text-sm sm:p-8">
      <div className="flex max-w-2xl flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <a href={hrefOf(task)} className="flex-1 font-medium text-base hover:underline">
              {titleOf(task)}
            </a>
            <Visitors id={task.id} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-muted-foreground text-xs">
            {fields.map((field) => (
              <Value key={field.name} entity={task as LocalEntity} field={field} />
            ))}
          </div>
        </div>
        <Comments targetId={task.id} draft={undefined} onDraftDone={() => {}} />
      </div>
    </div>
  );
}
