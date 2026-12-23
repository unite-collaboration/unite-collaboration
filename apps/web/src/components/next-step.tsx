import type { LocalEntity } from "@unite/sync";
import { CircleAlertIcon } from "lucide-react";
import { useClient, useList } from "@/hooks/use-sync";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { isOpen, nextStepOf } from "@/lib/opportunities";
import { cn } from "@/lib/utils";
import { RecordIcon } from "./record-badge";
import { Plain } from "./value";

interface NextStepProps {
  /** The opportunity. */
  id: string;
  className?: string;
}

/** The earliest open task about an opportunity. One that goes on without any stands out. */
export function NextStep({ id, className }: NextStepProps) {
  const client = useClient();
  // Drawn anew when any of them changes: the last one may just have been done.
  useList("task");
  useList("reference");
  const opportunity = client.get(id) as LocalEntity<"opportunity"> | undefined;
  if (!opportunity || !isOpen(opportunity)) return null;
  const task = nextStepOf(client, id) as LocalEntity | undefined;
  const due = fieldOf("task", "dueOn");
  if (!task) {
    return (
      <span className={cn("flex items-center gap-1.5 text-tone-amber", className)}>
        <CircleAlertIcon aria-hidden="true" className="size-3.5 shrink-0" />
        {t("No next step")}
      </span>
    );
  }
  const { dueOn } = (task as LocalEntity<"task">).data;
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5 text-muted-foreground", className)}>
      <RecordIcon entity={task} className="size-3.5" />
      <span className="sr-only">{t("Next step")}: </span>
      <span className="truncate">{titleOf(task)}</span>
      {due && dueOn && (
        <span className="shrink-0">
          <Plain entity={task} field={due} value={dueOn} />
        </span>
      )}
    </span>
  );
}
