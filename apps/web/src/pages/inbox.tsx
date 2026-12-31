import { CheckCheckIcon, InboxIcon } from "lucide-react";
import { useEffect } from "react";
import { NewsList } from "@/components/news-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Section } from "@/components/section";
import { Toolbar, Views } from "@/components/toolbar";
import { Button } from "@/components/ui/button";
import { useInbox } from "@/hooks/use-inbox";
import { useEntity } from "@/hooks/use-sync";
import { dayOf, useToday } from "@/hooks/use-today";
import { t } from "@/lib/i18n";
import { navigate, useAddress } from "@/lib/route";

/** What others want from this person. What is dealt with moves to a list of its own, so that empty means finished. */
export function InboxPage() {
  const { items, finished, done } = useInbox();
  const today = useToday();
  const view = new URLSearchParams(useAddress().query).get("view") === "done" ? "done" : "open";
  const listed = view === "done" ? finished : items;
  const isNew = ({ at }: (typeof items)[number]) => dayOf(at) === today;
  const groups = [
    { title: t("Today"), news: listed.filter(isNew) },
    { title: t("Earlier"), news: listed.filter((item) => !isNew(item)) },
  ].filter(({ news }) => news.length > 0);
  return (
    <Page
      title={t("Inbox")}
      layout="narrow"
      actions={
        view === "open" &&
        items.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => done(items.map(({ id }) => id))}>
            <CheckCheckIcon data-icon="inline-start" />
            {t("Clear all")}
          </Button>
        )
      }
    >
      <Toolbar>
        <Views
          views={[
            { id: "open", title: t("To do") },
            { id: "done", title: t("Done") },
          ]}
          current={view}
          onChange={(id) =>
            navigate(id === "done" ? "/inbox?view=done" : "/inbox", { replace: true })
          }
        />
      </Toolbar>
      {view === "done" && listed.length === 0 && (
        <Nothing icon={CheckCheckIcon} title={t("Nothing done yet")}>
          {t("Done in the last 30 days.")}
        </Nothing>
      )}
      {view === "open" && listed.length === 0 && (
        <Nothing icon={InboxIcon} title={t("Nothing new")}>
          {t("Mentions, tasks and answers for you.")}
        </Nothing>
      )}
      {groups.map(({ title, news }) => (
        <Section key={title} title={title} note={news.length}>
          <NewsList items={news} />
        </Section>
      ))}
    </Page>
  );
}

/**
 * Where a notification or an email leads: to what it is about. For a message, `id` is how this person takes part in the
 * conversation. Until that has arrived, the inbox is here.
 */
export function OpenNews({ id }: { id: string }) {
  const { items, finished, read } = useInbox();
  const item = [...items, ...finished].find((each) => each.id === id);
  const own = useEntity(id, "participant");
  const href = own ? `/messages/${own.data.conversationId}` : item?.href;
  useEffect(() => {
    if (!href) return;
    if (item) read(item);
    navigate(href, { replace: true });
  }, [href]);
  return <InboxPage />;
}
