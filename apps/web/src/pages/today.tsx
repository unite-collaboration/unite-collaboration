import { addDays } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  AlarmClockIcon,
  ArrowRightCircleIcon,
  CalendarDaysIcon,
  ListTodoIcon,
  type LucideIcon,
  SunIcon,
  UserRoundXIcon,
} from "lucide-react";
import { CreateButton } from "@/components/create-record";
import { DayPlanner, PlannedTask } from "@/components/day-planner";
import { NewsList } from "@/components/news-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Visitors } from "@/components/presence";
import { RecordRows } from "@/components/record-rows";
import { Topic, TopicPart } from "@/components/topic";
import { Button } from "@/components/ui/button";
import { useGoalsToReview } from "@/hooks/use-goals";
import { useInbox } from "@/hooks/use-inbox";
import { useOverview } from "@/hooks/use-overview";
import { dayOf } from "@/hooks/use-today";
import type { Tone } from "@/lib/choices";
import { describeDay, timeOf } from "@/lib/fields";
import { locale, n, t } from "@/lib/i18n";
import { hrefOf, titleOf } from "@/lib/links";
import { startOfMeeting } from "@/lib/meetings";
import { places } from "@/lib/navigation";
import { rememberedActor } from "@/lib/session";

const MAX_NEWS = 5;
const MAX_MEETINGS = 6;
/** Of a task, the first of them it has says where it belongs. */
const belongsTo = ["parentId", "aboutId", "projectId"];

/** The start: what this person has to do, whom they meet, and what is new. */
export function TodayPage() {
  const overview = useOverview();
  const { today, overdue, due, soon, next, unclaimed, meetings, finish, take } = overview;
  const goals = useGoalsToReview();
  const { items } = useInbox();
  const day = new Date(`${today}T00:00:00`).toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const groups: { title: string; icon: LucideIcon; tone: Tone; tasks: typeof due }[] = [
    { title: t("Overdue"), icon: AlarmClockIcon, tone: "red", tasks: overdue },
    { title: t("Due today"), icon: SunIcon, tone: "amber", tasks: due },
    { title: t("Next 7 days"), icon: CalendarDaysIcon, tone: "blue", tasks: soon },
    { title: t("Next, without a date"), icon: ArrowRightCircleIcon, tone: "gray", tasks: next },
  ];
  const shown = groups.filter(({ tasks }) => tasks.length > 0);
  const count = shown.reduce((sum, { tasks }) => sum + tasks.length, 0);

  return (
    <Page
      title={t("Today")}
      actions={
        <CreateButton type="task" preset={{ assigneeId: rememberedActor()?.id, status: "next" }} />
      }
    >
      <div className="flex flex-col gap-1">
        <p className="font-semibold text-2xl tracking-tight max-md:text-lg">{day}</p>
        <p className="text-muted-foreground text-sm">{summaryOf(overview)}</p>
      </div>
      <div className="grid flex-1 content-start items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Topic
          icon={ListTodoIcon}
          title={t("My tasks")}
          count={count}
          href="/tasks?view=days&who=me"
        >
          {shown.length === 0 && (
            <Nothing icon={SunIcon} title={t("Nothing to do")}>
              {t("Tasks that are due, or that are on your list of what comes next, appear here.")}
            </Nothing>
          )}
          <DayPlanner tasks={[...shown.flatMap(({ tasks }) => tasks), ...unclaimed]}>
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
        <div className="flex min-w-0 flex-col gap-6">
          <Topic
            icon={places.meetings.icon}
            title={t("Meetings")}
            count={meetings.length}
            href="/meetings"
          >
            {meetings.length === 0 && <Empty>{t("None in the next seven days.")}</Empty>}
            <Agenda meetings={meetings.slice(0, MAX_MEETINGS)} today={today} />
          </Topic>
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
          <Topic icon={places.inbox.icon} title={t("Inbox")} count={items.length} href="/inbox">
            {items.length === 0 && <Empty>{t("Nothing new.")}</Empty>}
            <div className="px-4 has-[ul:empty]:hidden">
              <NewsList items={items.slice(0, MAX_NEWS)} />
            </div>
          </Topic>
        </div>
      </div>
    </Page>
  );
}

const Empty = ({ children }: { children: string }) => (
  <p className="px-4 py-3 text-muted-foreground">{children}</p>
);

type Meeting = LocalEntity<"meeting">;

/** They are all within a week, where the weekday says the most. */
const nameOfDay = (day: string, today: string) =>
  day <= addDays(today, 1)
    ? describeDay(day, today)
    : new Date(`${day}T00:00:00`).toLocaleDateString(locale, {
        weekday: "long",
        day: "numeric",
        month: "short",
      });

/** Day by day, with the time in front, like a page in a calendar. */
function Agenda({ meetings, today }: { meetings: readonly Meeting[]; today: string }) {
  const days = new Map<string, Meeting[]>();
  for (const meeting of meetings) {
    const day = dayOf(startOfMeeting(meeting.data) ?? "");
    days.set(day, [...(days.get(day) ?? []), meeting]);
  }
  return [...days].map(([day, inside]) => (
    <TopicPart key={day} title={nameOfDay(day, today)}>
      <ul className="flex flex-col divide-y">
        {inside.map((meeting) => (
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
    </TopicPart>
  ));
}

/** The day in one line. */
function summaryOf({ overdue, due, meetings, today }: ReturnType<typeof useOverview>) {
  const later = meetings.filter(({ data }) => dayOf(startOfMeeting(data) ?? "") === today).length;
  const parts = [
    overdue.length > 0 && t("{n} overdue", { n: overdue.length }),
    due.length > 0 && t("{n} due today", { n: due.length }),
    later > 0 && n(later, "{n} meeting today", "{n} meetings today"),
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : t("Nothing is due today");
}
