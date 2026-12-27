import type { LocalEntity } from "@unite/sync";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { useSteady } from "@/hooks/use-steady";
import { useClient, useList } from "@/hooks/use-sync";
import { opensLink } from "@/lib/click";
import { fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { countDone, tasksInside } from "@/lib/subtasks";
import { useOutline, Visitors } from "./presence";
import { RecordTitle } from "./record-badge";
import { StepCell } from "./step-cell";
import { TaskBar } from "./task-progress";
import { PersonOf, Value } from "./value";

interface ProjectCardsProps {
  projects: readonly LocalEntity[];
  /** Added to the links, to keep the filter of the page. */
  search?: string;
}

/** Each project with how far it is. A project rarely changes its status, so there are no columns to move it through. */
export function ProjectCards({ projects, search = "" }: ProjectCardsProps) {
  const { shown, hidden, showMore, hold, release } = useSteady(projects);
  return (
    <div className="flex flex-col items-start gap-2">
      <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-3">
        {shown.map((project) => (
          <li key={project.id} className="min-w-0">
            <ProjectCard
              project={project as LocalEntity<"project">}
              search={search}
              onStart={hold}
              onFinish={release}
            />
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <Button variant="ghost" size="sm" onClick={showMore}>
          {t("Show more ({n})", { n: hidden })}
        </Button>
      )}
    </div>
  );
}

interface ProjectCardProps {
  project: LocalEntity<"project">;
  search: string;
  onStart: () => void;
  onFinish: () => void;
}

const status = fieldOf("project", "status");
const company = fieldOf("project", "companyId");
const due = fieldOf("project", "dueOn");

const ProjectCard = memo(function ProjectCard(props: ProjectCardProps) {
  const { project, search, onStart, onFinish } = props;
  const { id, data } = project;
  const entity = project as LocalEntity;
  return (
    <article
      data-record={id}
      {...opensLink}
      style={useOutline(id)}
      className="lifts group relative flex h-full cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 text-sm"
    >
      <Visitors id={id} className="absolute -top-2 right-3 z-10" />
      <div className="flex flex-col gap-1">
        <h2 className="wrap-anywhere font-medium text-base">
          <a
            href={hrefOf(entity) + search}
            className="rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover:underline"
          >
            <RecordTitle entity={entity} />
          </a>
        </h2>
        {status && (
          <div className="w-fit max-w-full">
            <StepCell entity={entity} field={status} onStart={onStart} onFinish={onFinish} />
          </div>
        )}
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <Progress id={id} />
        <div className="flex min-h-6 items-center gap-3 text-muted-foreground text-xs">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 *:min-w-0 *:max-w-full *:truncate">
            {data.companyId && company && (
              <span>
                <Value entity={entity} field={company} />
              </span>
            )}
            {data.dueOn && due && (
              <span>
                {t("Due")} <Value entity={entity} field={due} />
              </span>
            )}
          </span>
          {data.ownerId && <PersonOf id={data.ownerId} />}
        </div>
      </div>
    </article>
  );
});

/** Nothing as long as there are no tasks. */
function Progress({ id }: { id: string }) {
  const client = useClient();
  // Drawn anew when any of them changes.
  useList("task");
  const tasks = tasksInside(client, id);
  if (!tasks.length) return null;
  return (
    <div className="flex items-center gap-2 text-muted-foreground text-xs tabular-nums">
      <TaskBar tasks={tasks} className="h-1.5 flex-1" />
      {countDone(tasks)}/{tasks.length}
    </div>
  );
}
