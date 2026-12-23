import type { LocalEntity } from "@unite/sync";
import { useList } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { AddRecord } from "./add-record";
import { RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";

/** Everything that contributes to a goal. */
export function GoalContent({ entity: { id } }: { entity: LocalEntity }) {
  const projects = useList("project").filter(({ data }) => data.goalId === id);
  const ideas = useList("idea").filter(({ data }) => data.goalId === id);
  return (
    <>
      <Section
        title={t("Projects")}
        note={projects.length || undefined}
        action={<AddRecord type="project" preset={{ goalId: id }} />}
      >
        {projects.length > 0 && (
          <TableFrame>
            <RecordRows
              entities={projects as readonly LocalEntity[]}
              fields={["status", "ownerId", "dueOn"]}
            />
          </TableFrame>
        )}
      </Section>
      <Section
        title={t("Ideas")}
        note={ideas.length || undefined}
        action={<AddRecord type="idea" preset={{ goalId: id }} />}
      >
        {ideas.length > 0 && (
          <TableFrame>
            <RecordRows entities={ideas as readonly LocalEntity[]} fields={["status"]} />
          </TableFrame>
        )}
      </Section>
    </>
  );
}
