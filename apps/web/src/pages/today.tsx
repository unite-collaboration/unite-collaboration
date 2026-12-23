import { addDays } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { SunIcon } from "lucide-react";
import { CreateButton } from "@/components/create-record";
import { NewsList } from "@/components/news-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Visitors } from "@/components/presence";
import { Section } from "@/components/section";
import { Checkbox } from "@/components/ui/checkbox";
import { Value } from "@/components/value";
import { useInbox } from "@/hooks/use-inbox";
import { useOverview } from "@/hooks/use-overview";
import { dayOf } from "@/hooks/use-today";
import { describeDay, fieldOf, timeOf } from "@/lib/fields";
import { hrefOf, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";

const MAX_NEWS = 5;
const MAX_MEETINGS = 6;

/** The start: what this person has to do, whom they meet, and what is new. */
export function TodayPage() {
  const overview = useOverview();
  const { today, overdue, due, next, meetings, finish } = overview;
  const { items } = useInbox();
  const day = new Date(`${today}T00:00:00`).toLocaleDateString("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const groups = [
    { title: "Overdue", tasks: overdue },
    { title: "Due today", tasks: due },
    { title: "Next", tasks: next },
  ].filter(({ tasks }) => tasks.length > 0);

  return (
    <Page
      title="Today"
      actions={
        <CreateButton type="task" preset={{ assigneeId: rememberedActor()?.id, status: "next" }} />
      }
    >
      <div className="flex flex-col gap-1">
        <p className="font-semibold text-2xl tracking-tight">{day}</p>
        <p className="text-muted-foreground text-sm">{summaryOf(overview)}</p>
      </div>
      <div className="grid flex-1 content-start gap-8 lg:gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {groups.length === 0 && (
            <Nothing icon={SunIcon} title="Nothing to do">
              Tasks that are due, or that are on your list of what comes next, appear here.
            </Nothing>
          )}
          {groups.map(({ title, tasks }) => (
            <Section key={title} title={title} note={tasks.length}>
              <ul className="flex flex-col">
                {tasks.map((task) => (
                  <TaskItem key={task.id} task={task} isToday={tasks === due} onFinish={finish} />
                ))}
              </ul>
            </Section>
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Meetings" action={<More href="#/meetings" />}>
            {meetings.length === 0 && (
              <p className="text-muted-foreground">None in the next seven days.</p>
            )}
            <Agenda meetings={meetings.slice(0, MAX_MEETINGS)} today={today} />
          </Section>
          <Section title="Inbox" note={items.length || undefined} action={<More href="#/inbox" />}>
            {items.length === 0 && <p className="text-muted-foreground">Nothing new.</p>}
            <NewsList items={items.slice(0, MAX_NEWS)} />
          </Section>
        </div>
      </div>
    </Page>
  );
}

const More = ({ href }: { href: string }) => (
  <a href={href} className="text-muted-foreground hover:text-foreground hover:underline">
    Show all
  </a>
);

interface TaskItemProps {
  task: LocalEntity<"task">;
  /** The day does not have to be said again. */
  isToday: boolean;
  onFinish: (id: string, done: boolean) => void;
}

function TaskItem({ task, isToday, onFinish }: TaskItemProps) {
  const isDone = task.data.status === "done";
  const names = isToday ? ["projectId"] : ["projectId", "dueOn"];
  const fields = names.flatMap((name) => fieldOf("task", name) ?? []);
  return (
    <li className="-mx-3 flex items-center gap-3 rounded-xl px-3 transition-colors hover:bg-muted/50">
      <Checkbox
        checked={isDone}
        aria-label={`Done: ${titleOf(task)}`}
        onCheckedChange={(checked) => onFinish(task.id, checked)}
      />
      <a
        href={hrefOf(task)}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span
          className={cn(
            "wrap-anywhere mr-auto font-medium",
            isDone && "text-muted-foreground line-through",
          )}
        >
          {titleOf(task)}
        </span>
        <Visitors id={task.id} />
        {fields.map((field) => (
          <span key={field.name} className="text-muted-foreground empty:hidden">
            <Value entity={task as LocalEntity} field={field} />
          </span>
        ))}
      </a>
    </li>
  );
}

type Meeting = LocalEntity<"meeting">;

/** They are all within a week, where the weekday says the most. */
const nameOfDay = (day: string, today: string) =>
  day <= addDays(today, 1)
    ? describeDay(day, today)
    : new Date(`${day}T00:00:00`).toLocaleDateString("en", {
        weekday: "long",
        day: "numeric",
        month: "short",
      });

/** Day by day, with the time in front, like a page in a calendar. */
function Agenda({ meetings, today }: { meetings: readonly Meeting[]; today: string }) {
  const days = new Map<string, Meeting[]>();
  for (const meeting of meetings) {
    const day = dayOf(meeting.data.startsAt ?? "");
    days.set(day, [...(days.get(day) ?? []), meeting]);
  }
  return [...days].map(([day, inside]) => (
    <div key={day} className="flex flex-col gap-1">
      <h3 className="text-muted-foreground text-xs">{nameOfDay(day, today)}</h3>
      <ul className="flex flex-col">
        {inside.map((meeting) => (
          <li key={meeting.id}>
            <a
              href={hrefOf(meeting)}
              className="-mx-3 flex items-center gap-3 rounded-xl px-3 py-2 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <span className="w-18 shrink-0 text-muted-foreground tabular-nums">
                {timeOf(meeting.data.startsAt ?? "")}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "w-0.5 self-stretch rounded-full bg-border",
                  day === today && "bg-primary",
                )}
              />
              <span className="wrap-anywhere min-w-0 flex-1 font-medium">{titleOf(meeting)}</span>
              <Visitors id={meeting.id} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/** The day in one line. */
function summaryOf({ overdue, due, meetings, today }: ReturnType<typeof useOverview>) {
  const later = meetings.filter(({ data }) => dayOf(data.startsAt ?? "") === today).length;
  const parts = [
    overdue.length > 0 && `${overdue.length} overdue`,
    due.length > 0 && `${due.length} due today`,
    later > 0 && `${later} ${later === 1 ? "meeting" : "meetings"} today`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing is due today";
}
