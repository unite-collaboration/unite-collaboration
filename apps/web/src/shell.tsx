import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { AppCommands } from "@/components/app-commands";
import { AppSidebar } from "@/components/app-sidebar";
import { FileInbox } from "@/components/file-inbox";
import { Following } from "@/components/following";
import { Questions } from "@/components/questions";
import { RecordDrawer } from "@/components/record-drawer";
import { RecordingPill } from "@/components/recording";
import { Search } from "@/components/search";
import { TabBar } from "@/components/tab-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useBadge } from "@/hooks/use-badge";
import { useChecking } from "@/hooks/use-checking";
import { useKeepLanguage } from "@/hooks/use-keep-language";
import { useLoading } from "@/hooks/use-loading";
import { useWhereabouts } from "@/hooks/use-presence";
import { useAskForPush, useKeepPush, useNotifyWhileOpen } from "@/hooks/use-push";
import { useTakeRecordings } from "@/hooks/use-recording";
import { useShareVoices } from "@/hooks/use-shared-voices";
import { useSync } from "@/hooks/use-sync";
import { useUndoKeys } from "@/hooks/use-undo";
import { sections } from "@/lib/links";
import { useAddress, useRoute } from "@/lib/route";
import { onSearchWanted } from "@/lib/search";
import { AssetsPage } from "@/pages/assets";
import { ContentPage } from "@/pages/content";
import { FilesPage } from "@/pages/files";
import { FinancesPage } from "@/pages/finances";
import { InboxPage, OpenNews } from "@/pages/inbox";
import { LoadingPage } from "@/pages/loading";
import { MessagesPage } from "@/pages/messages";
import { ExpensesPage, IncomePage } from "@/pages/money";
import { ProfilePage } from "@/pages/profile";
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
  const route = useRoute();
  // At once and not a moment later: iOS shows its keyboard only for a field that is focused while the finger still does something.
  const openSearch = useCallback(
    (words = "") => flushSync(() => setSearch({ open: true, words })),
    [],
  );
  useAskForPush();
  useNotifyWhileOpen();
  useBadge();
  useUndoKeys();
  useWhereabouts();
  useTakeRecordings();
  useShareVoices();

  useEffect(() => onSearchWanted(openSearch), [openSearch]);

  // Whoever gets somewhere else meanwhile, such as with a notification, wants to see that.
  useEffect(() => setSearch((current) => ({ ...current, open: false })), [route]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      openSearch();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [openSearch]);

  return (
    <Questions>
      <SidebarProvider
        defaultOpen={!document.cookie.includes("sidebar_state=false")}
        style={{ "--sidebar-width-icon": "var(--rail)" } as CSSProperties}
      >
        <AppSidebar onSearch={() => openSearch()} />
        <AppCommands onSearch={openSearch} />
        <SidebarInset className="min-w-0">
          <CurrentPage />
        </SidebarInset>
        <TabBar />
        <RecordDrawer />
        <Following />
        <RecordingPill />
        <FileInbox />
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
    case "finances":
      return <FinancesPage />;
    case "content":
      return <ContentPage />;
    case "trash":
      return <TrashPage />;
    case "settings":
      return <SettingsPage section={id} />;
    case "profile":
      return <ProfilePage />;
  }
  const type = section && section in sections && sections[section as keyof typeof sections];
  if (!type) return <TodayPage />;
  if (id) return <RecordPage key={id} id={id} type={type} />;
  if (type === "task") return <TasksPage />;
  if (type === "file") return <FilesPage />;
  if (type === "asset" || type === "template" || type === "design_system")
    return <AssetsPage key={type} type={type} />;
  if (type === "income" || type === "invoice") return <IncomePage />;
  if (type === "expense") return <ExpensesPage />;
  return <RecordsPage key={type} type={type} />;
}
