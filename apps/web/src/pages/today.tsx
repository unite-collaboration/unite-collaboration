import type { LocalEntity } from "@unite/sync";
import {
  AlarmClockIcon,
  ArrowRightIcon,
  CircleCheckBigIcon,
  ListTodoIcon,
  type LucideIcon,
  SunIcon,
  UserRoundXIcon,
} from "lucide-react";
import { CreateButton } from "@/components/create-record";
import { DayPlanner, PlannedTask } from "@/components/day-planner";
import { LinkButton } from "@/components/link-button";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Visitors } from "@/components/presence";
import { RecordRows } from "@/components/record-rows";
import { Topic, TopicPart } from "@/components/topic";
import { Button } from "@/components/ui/button";
import { useGoalsToReview } from "@/hooks/use-goals";
import { useOverview } from "@/hooks/use-overview";
import type { Tone } from "@/lib/choices";
import { timeOf } from "@/lib/fields";
import { locale, n, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { places } from "@/lib/navigation";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";

/** Of a task, the first of them it has says where it belongs. */
const belongsTo = ["parentId", "aboutId", "projectId"];

/**
 * The start: what is late, and what is due or takes place today. Everything that is still to come is elsewhere,
 * so that this page can be empty, and then the day is done.
 */
export function TodayPage() {
  const overview = useOverview();
  const { today, overdue, due, unclaimed, meetings, finished, finish, take } = overview;
  const goals = useGoalsToReview();
  const day = new Date(`${today}T00:00:00`).toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const groups: { title: string; icon: LucideIcon; tone: Tone; tasks: typeof due }[] = [
    { title: t("Overdue"), icon: AlarmClockIcon, tone: "red", tasks: overdue },
    { title: t("Due today"), icon: SunIcon, tone: "amber", tasks: due },
  ];
  const shown = groups.filter(({ tasks }) => tasks.length > 0);
  const count = overdue.length + due.length;
  const hasTasks = count + unclaimed.length > 0;
  const hasMore = meetings.length + goals.length > 0;

  return (
    <Page
      title={t("Today")}
      actions={
        <CreateButton
          type="task"
          preset={{ assigneeId: rememberedActor()?.id, status: "next", dueOn: today }}
        />
      }
    >
      <div className="flex flex-col gap-1">
        <p className="font-semibold text-2xl tracking-tight max-md:text-lg">{day}</p>
        {(hasTasks || hasMore) && (
          <p className="text-muted-foreground text-sm">{summaryOf(overview)}</p>
        )}
      </div>
      {!hasTasks && !hasMore && <AllDone finished={finished} />}
      <div
        className={cn(
          "grid content-start items-start gap-6 empty:hidden",
          hasTasks && hasMore && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
        )}
      >
        {hasTasks && (
          <Topic
            icon={ListTodoIcon}
            title={t("My tasks")}
            count={count}
            href="/tasks?view=days&who=me"
          >
            <DayPlanner tasks={[...overdue, ...due, ...unclaimed]}>
              {shown.map(({ title, icon, tone, tasks }) => (
                <TopicPart key={title} title={title} icon={icon} tone={tone} count={tasks.length}>
                  <ul className="flex flex-col divide-y">
                    {tasks.map((task) => (
                      <PlannedTask
                        key={task.id}
                        task={task}
                        // The day does not have to be said again.
                        fields={[...belongsTo, ...(tasks === due ? [] : ["dueOn"])]}
                        onFinish={finish}
                        goesWhenDone
                      />
                    ))}
                  </ul>
                </TopicPart>
              ))}
              {unclaimed.length > 0 && (
                <TopicPart
                  title={t("Nobody has taken it yet")}
                  icon={UserRoundXIcon}
                  tone="gray"
                  count={unclaimed.length}
                >
                  <ul className="flex flex-col divide-y">
                    {unclaimed.map((task) => (
                      <PlannedTask
                        key={task.id}
                        task={task}
                        fields={[...belongsTo, "dueOn"]}
                        onFinish={finish}
                        goesWhenDone
                        action={
                          <Button variant="outline" size="xs" onClick={() => take(task.id)}>
                            {t("I do it")}
                          </Button>
                        }
                      />
                    ))}
                  </ul>
                </TopicPart>
              )}
            </DayPlanner>
          </Topic>
        )}
        {hasMore && (
          <div className="flex min-w-0 flex-col gap-6">
            {meetings.length > 0 && (
              <Topic
                icon={places.meetings.icon}
                title={t("Meetings")}
                count={meetings.length}
                href="/meetings"
              >
                <Agenda meetings={meetings} />
              </Topic>
            )}
            {goals.length > 0 && (
              <Topic
                icon={places.goals.icon}
                title={t("Goals to look at again")}
                count={goals.length}
                href="/goals"
              >
                <RecordRows entities={goals as readonly LocalEntity[]} fields={["reviewOn"]} />
              </Topic>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}

/** The reward for whoever is through with it. What comes next is one click away, but only for those who want it. */
function AllDone({ finished }: { finished: number }) {
  return (
    <Nothing
      icon={CircleCheckBigIcon}
      title={t("Nothing left for today")}
      action={
        <LinkButton variant="outline" href="/tasks?view=days&who=me">
          {t("See what comes next")}
          <ArrowRightIcon data-icon="inline-end" />
        </LinkButton>
      }
    >
      {finished > 0
        ? n(finished, "You finished {n} task today.", "You finished {n} tasks today.")
        : t("Nothing is overdue, and nothing is due.")}
    </Nothing>
  );
}

/** With the time in front, like a page in a calendar. */
function Agenda({ meetings }: { meetings: readonly LocalEntity<"meeting">[] }) {
  return (
    <ul className="flex flex-col divide-y">
      {meetings.map((meeting) => (
        <li key={meeting.id} data-record={meeting.id}>
          <a
            href={hrefOf(meeting)}
            className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <span className="w-16 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">
              {meeting.data.startsAt ? timeOf(meeting.data.startsAt) : t("All day")}
            </span>
            <span className="wrap-anywhere min-w-0 flex-1 font-medium">{titleOf(meeting)}</span>
            <Visitors id={meeting.id} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The day in one line. */
function summaryOf({ overdue, due, meetings }: ReturnType<typeof useOverview>) {
  const parts = [
    overdue.length > 0 && t("{n} overdue", { n: overdue.length }),
    due.length > 0 && t("{n} due today", { n: due.length }),
    meetings.length > 0 && n(meetings.length, "{n} meeting today", "{n} meetings today"),
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : t("Nothing is due today");
}
