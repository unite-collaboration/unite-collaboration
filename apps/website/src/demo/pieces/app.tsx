import type { EntityType } from "@unite/contracts";
import { useEffect } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { TabBar } from "@/components/tab-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { toast } from "@/components/ui/toast";
import { sections } from "@/lib/links";
import { ContentPage } from "@/pages/content";
import { FinancesPage } from "@/pages/finances";
import { InboxPage } from "@/pages/inbox";
import { ExpensesPage, IncomePage } from "@/pages/money";
import { RecordsPage } from "@/pages/records";
import { TasksPage } from "@/pages/tasks";
import { TodayPage } from "@/pages/today";
import { useDemoAddress } from "../address";
import { Stage } from "../stage";

const title = document.title;

/** The sidebar and most of the pages of the app, in a window of the website. */
export default function AppPiece() {
  const { section } = useDemoAddress();
  // The pages set the title of the window, but this one belongs to the website.
  useEffect(() => {
    document.title = title;
  });
  return (
    <Stage>
      {/* What is fixed to the screen in the app is fixed to this box, and as tall as it. */}
      <div className="h-full transform-gpu overflow-hidden [&_.h-svh]:h-full [&_[data-slot=sidebar-wrapper]]:h-full [&_[data-slot=sidebar-wrapper]]:min-h-0">
        <SidebarProvider>
          <AppSidebar
            onSearch={() =>
              toast.add({ title: "The search is only in the app itself, not on this website." })
            }
          />
          <SidebarInset className="min-w-0 overflow-y-auto">
            <CurrentPage section={section} />
          </SidebarInset>
          <TabBar />
        </SidebarProvider>
      </div>
    </Stage>
  );
}

function CurrentPage({ section }: { section: string }) {
  if (section === "inbox") return <InboxPage />;
  if (section === "finances") return <FinancesPage />;
  if (section === "income" || section === "invoices") return <IncomePage />;
  if (section === "expenses") return <ExpensesPage />;
  if (section === "content") return <ContentPage />;
  if (section === "tasks") return <TasksPage />;
  const type: EntityType | undefined = sections[section as keyof typeof sections];
  return type ? <RecordsPage key={type} type={type} /> : <TodayPage />;
}
