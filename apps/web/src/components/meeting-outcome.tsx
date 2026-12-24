import type { EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useOutcome } from "@/hooks/use-outcome";
import { useClient } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { sectionOf } from "@/lib/links";
import { dayOfMeeting } from "@/lib/meetings";
import { type PlaceName, places } from "@/lib/navigation";
import { AddRecord } from "./add-record";
import { AddTask } from "./add-task";
import { RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";
import { TopicPart } from "./topic";

/** What is worth knowing about each, besides its title. */
const details: Partial<Record<EntityType, string[]>> = {
  task: ["status", "assigneeId", "dueOn"],
  opportunity: ["stage", "ownerId"],
  project: ["status", "ownerId"],
  idea: ["status"],
  feedback: ["companyId"],
};

/** Next to the result, without anybody keeping a list: it follows from what is connected with the meeting. */
export function MeetingOutcome({ meeting: { id, data } }: { meeting: LocalEntity<"meeting"> }) {
  const client = useClient();
  const groups = useOutcome(id);

  async function add(title: string) {
    const taskId = await client.create("task", {
      title,
      ...(data.projectId && { projectId: data.projectId }),
      ...(data.opportunityId && { aboutId: data.opportunityId }),
    });
    await client.create("reference", { fromId: taskId, toId: id, kind: "source" });
  }

  return (
    <Section title={t("What came of it")}>
      {groups.length > 0 && (
        <TableFrame>
          {groups.map(({ type, inside }) => (
            <TopicPart
              key={type}
              title={places[sectionOf(type) as PlaceName].title}
              count={inside.length}
            >
              <RecordRows entities={inside} fields={details[type]} />
            </TopicPart>
          ))}
        </TableFrame>
      )}
      <AddTask onAdd={add} />
      <div className="flex flex-wrap gap-2">
        <AddRecord
          type="feedback"
          label={t("Feedback")}
          preset={{ meetingId: id, companyId: data.companyId, saidOn: dayOfMeeting(data) }}
        />
        <AddRecord type="idea" label={t("Idea")} sourceId={id} />
        {!data.opportunityId && (
          <AddRecord
            type="opportunity"
            label={t("Opportunity")}
            preset={{ companyId: data.companyId }}
            sourceId={id}
          />
        )}
      </div>
    </Section>
  );
}
