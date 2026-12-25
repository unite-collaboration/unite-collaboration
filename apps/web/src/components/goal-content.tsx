import type { LocalEntity } from "@unite/sync";
import { CalendarClockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGoal } from "@/hooks/use-goals";
import { dateOfDay } from "@/lib/fields";
import { n, t } from "@/lib/i18n";
import { AddRecord } from "./add-record";
import { Note } from "./note";
import { LongField } from "./record-fields";
import { RecordRows } from "./record-rows";
import { Section } from "./section";
import { TableFrame } from "./table-frame";
import { TaskBar } from "./task-progress";

/** Where a goal stands, and everything that contributes to it. */
export function GoalContent({ goal }: { goal: LocalEntity<"goal"> }) {
  const { id, data } = goal;
  const { projects, ideas, isToReview, review, nextReview } = useGoal(goal);
  return (
    <>
      {isToReview && data.reviewOn && (
        <Note
          icon={CalendarClockIcon}
          tone="amber"
          action={
            <Button variant="outline" size="sm" onClick={review}>
              {t("Done, again on {day}", { day: dateOfDay(nextReview) })}
            </Button>
          }
        >
          {t(
            "You wanted to look at this again on {day}. Is what it says about where it stands still right?",
            {
              day: dateOfDay(data.reviewOn),
            },
          )}
        </Note>
      )}
      <LongField
        entity={goal as LocalEntity}
        name="summary"
        placeholder={t("How far it is today, for example 12 of 20")}
      />
      <Progress goal={goal} />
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

/** What was done for it so far, and how much time is left. Whether that is enough, only people can tell. */
function Progress({ goal }: { goal: LocalEntity<"goal"> }) {
  const { tasks, done, daysLeft } = useGoal(goal);
  const time =
    daysLeft === undefined
      ? undefined
      : daysLeft < 0
        ? n(-daysLeft, "{n} day over the date", "{n} days over the date")
        : n(daysLeft, "{n} day left", "{n} days left");
  if (!tasks.length && !time) return null;
  return (
    <div className="flex flex-col gap-2 text-muted-foreground text-sm">
      <p className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        {tasks.length > 0 && (
          <span>
            {t("{done} of {all} tasks of its projects are done", { done, all: tasks.length })}
          </span>
        )}
        {time && (
          <span className={daysLeft !== undefined && daysLeft < 0 ? "text-destructive" : ""}>
            {time}
          </span>
        )}
      </p>
      {tasks.length > 0 && <TaskBar tasks={tasks} />}
    </div>
  );
}
