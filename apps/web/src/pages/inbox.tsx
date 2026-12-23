import { CheckCheckIcon, InboxIcon } from "lucide-react";
import { useEffect } from "react";
import { NewsList } from "@/components/news-list";
import { Nothing } from "@/components/nothing";
import { Page } from "@/components/page";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { useInbox } from "@/hooks/use-inbox";
import { dayOf, useToday } from "@/hooks/use-today";
import { t } from "@/lib/i18n";
import { navigate } from "@/lib/route";

/** What others want from this person. What is dealt with goes away, so that empty means finished. */
export function InboxPage() {
  const { items, done } = useInbox();
  const today = useToday();
  const isNew = ({ at }: (typeof items)[number]) => dayOf(at) === today;
  const groups = [
    { title: t("Today"), news: items.filter(isNew) },
    { title: t("Earlier"), news: items.filter((item) => !isNew(item)) },
  ].filter(({ news }) => news.length > 0);
  return (
    <Page
      title={t("Inbox")}
      layout="narrow"
      actions={
        items.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => done(items.map(({ id }) => id))}>
            <CheckCheckIcon data-icon="inline-start" />
            {t("Clear all")}
          </Button>
        )
      }
    >
      {items.length === 0 && (
        <Nothing icon={InboxIcon} title={t("Nothing new")}>
          {t("Here you find out when somebody mentions you, assigns you a task or answers you.")}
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

/** Where a notification or an email leads: to what it is about. Until that has arrived, the inbox is here. */
export function OpenNews({ id }: { id: string }) {
  const { items, done } = useInbox();
  const href = items.find((item) => item.id === id)?.href;
  useEffect(() => {
    if (!href) return;
    done([id]);
    navigate(href, { replace: true });
  }, [href]);
  return <InboxPage />;
}
