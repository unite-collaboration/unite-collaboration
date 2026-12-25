import { useEffect, useState } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { Questions } from "@/components/questions";
import { RecordDrawer } from "@/components/record-drawer";
import { Search } from "@/components/search";
import { TabBar } from "@/components/tab-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useChecking } from "@/hooks/use-checking";
import { useKeepLanguage } from "@/hooks/use-keep-language";
import { useLoading } from "@/hooks/use-loading";
import { useWhereabouts } from "@/hooks/use-presence";
import { useKeepPush, useNotifyWhileOpen } from "@/hooks/use-push";
import { useSync } from "@/hooks/use-sync";
import { sections } from "@/lib/links";
import { useAddress } from "@/lib/route";
import { onSearchWanted } from "@/lib/search";
import { FilesPage } from "@/pages/files";
import { InboxPage, OpenNews } from "@/pages/inbox";
import { LiquidityPage } from "@/pages/liquidity";
import { LoadingPage } from "@/pages/loading";
import { MessagesPage } from "@/pages/messages";
import { MorePage } from "@/pages/more";
import { RecordPage } from "@/pages/record";
import { RecordsPage } from "@/pages/records";
import { SettingsPage } from "@/pages/settings";
import { SignIn } from "@/pages/sign-in";
import { TasksPage } from "@/pages/tasks";
import { TodayPage } from "@/pages/today";
import { TrashPage } from "@/pages/trash";

export function Shell() {
  const client = useSync();
  const isChecking = useChecking();
  const { loading, isFirst } = useLoading();
  useKeepPush();
  useKeepLanguage();
  if (client.status === "signed-out") return <SignIn />;
  // The page is about to load again, see `leave`.
  if (isChecking || client.status === "erased") return null;
  if (loading && isFirst) return <LoadingPage {...loading} />;
  return <Frame />;
}

function Frame() {
  const [search, setSearch] = useState({ open: false, words: "" });
  useNotifyWhileOpen();
  useWhereabouts();

  useEffect(() => onSearchWanted((words) => setSearch({ open: true, words })), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setSearch({ open: true, words: "" });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <Questions>
      <SidebarProvider defaultOpen={!document.cookie.includes("sidebar_state=false")}>
        <AppSidebar onSearch={() => setSearch({ open: true, words: "" })} />
        <SidebarInset className="min-w-0">
          <CurrentPage />
        </SidebarInset>
        <TabBar />
        <RecordDrawer />
        <Search
          open={search.open}
          words={search.words}
          onOpenChange={(open) => setSearch((current) => ({ ...current, open }))}
        />
      </SidebarProvider>
    </Questions>
  );
}

function CurrentPage() {
  const { section, id } = useAddress();
  switch (section) {
    case "inbox":
      return id ? <OpenNews key={id} id={id} /> : <InboxPage />;
    case "messages":
      return <MessagesPage id={id} />;
    case "liquidity":
      return <LiquidityPage />;
    case "more":
      return <MorePage />;
    case "trash":
      return <TrashPage />;
    case "settings":
      return <SettingsPage section={id} />;
    // Where the settings used to be. Emails that were sent still lead there.
    case "profile":
      return <SettingsPage />;
  }
  const type = section && section in sections && sections[section as keyof typeof sections];
  if (!type) return <TodayPage />;
  if (id) return <RecordPage key={id} id={id} type={type} />;
  if (type === "task") return <TasksPage />;
  if (type === "file") return <FilesPage />;
  return <RecordsPage key={type} type={type} />;
}
