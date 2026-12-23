import type { LocalEntity } from "@unite/sync";
import { SunIcon } from "lucide-react";
import { CreateButton } from "@/components/create-record";
import { NewsList } from "@/components/news-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Visitors } from "@/components/presence";
import { Section } from "@/components/section";
import { Checkbox } from "@/components/ui/checkbox";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Value } from "@/components/value";
import { useInbox } from "@/hooks/use-inbox";
import { useOverview } from "@/hooks/use-overview";
import { fieldOf } from "@/lib/fields";
import { hrefOf, titleOf } from "@/lib/links";
import { rememberedActor } from "@/lib/session";
import { cn } from "@/lib/utils";

const MAX_NEWS = 5;
const MAX_MEETINGS = 6;

/** The start: what this person has to do, whom they meet, and what is new. */
export function TodayPage() {
  const { today, overdue, due, next, meetings, finish } = useOverview();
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
      <p className="font-semibold text-2xl tracking-tight">{day}</p>
      <div className="grid flex-1 content-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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
                  <TaskItem key={task.id} task={task} onFinish={finish} />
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
            <ul className="flex flex-col empty:hidden">
              {meetings.slice(0, MAX_MEETINGS).map((meeting) => (
                <MeetingItem key={meeting.id} meeting={meeting} />
              ))}
            </ul>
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
  onFinish: (id: string, done: boolean) => void;
}

function TaskItem({ task, onFinish }: TaskItemProps) {
  const isDone = task.data.status === "done";
  const fields = ["projectId", "dueOn"].flatMap((name) => fieldOf("task", name) ?? []);
  return (
    <li className="flex items-center gap-3 border-b last:border-b-0">
      <Checkbox
        checked={isDone}
        aria-label={`Done: ${titleOf(task)}`}
        onCheckedChange={(checked) => onFinish(task.id, checked)}
      />
      <a
        href={hrefOf(task)}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg py-3 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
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

function MeetingItem({ meeting }: { meeting: LocalEntity<"meeting"> }) {
  const starts = new Date(meeting.data.startsAt ?? "");
  return (
    <li>
      <Item size="xs" className="-mx-3 w-auto" render={<a href={hrefOf(meeting)} />}>
        <ItemContent className="min-w-0">
          <ItemTitle>{titleOf(meeting)}</ItemTitle>
          <ItemDescription>
            {starts.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "short" })}
          </ItemDescription>
        </ItemContent>
        <ItemActions className="text-muted-foreground tabular-nums">
          {starts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </ItemActions>
      </Item>
    </li>
  );
}
