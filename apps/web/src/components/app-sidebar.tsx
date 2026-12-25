import { SearchIcon } from "lucide-react";
import { type ComponentProps, useEffect } from "react";
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useConversations } from "@/hooks/use-conversations";
import { useInbox } from "@/hooks/use-inbox";
import { t } from "@/lib/i18n";
import { type PlaceName, places } from "@/lib/navigation";
import { useAddress, useRoute } from "@/lib/route";
import { NavMain } from "./nav-main";
import { NavSecondary } from "./nav-secondary";
import { NavUser } from "./nav-user";

/** After the block `sidebar-07` of shadcn, with the header and the second menu of `sidebar-08`. */
export function AppSidebar({
  onSearch,
  ...props
}: ComponentProps<typeof Sidebar> & { onSearch: () => void }) {
  const { section } = useAddress();
  const route = useRoute();
  const { setOpenMobile } = useSidebar();
  // On a phone, the sidebar covers the page it leads to.
  useEffect(() => setOpenMobile(false), [route, setOpenMobile]);

  const current = (section && section in places ? section : "today") as PlaceName;
  const news = {
    inbox: useInbox().items.length,
    messages: useConversations().reduce((sum, { unread }) => sum + unread, 0),
  };
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="h-16 justify-center">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton variant="outline" tooltip={t("Search")} onClick={onSearch}>
              <SearchIcon />
              <span>{t("Search")}</span>
              <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">
                {/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"}
              </Kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      {/* Folded, it scrolls as well: otherwise the last places are out of reach on a small screen. */}
      <SidebarContent className="gap-0 group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto">
        <NavMain current={current} news={news} />
      </SidebarContent>
      <SidebarFooter>
        {/* Not where the rest scrolls: on a low screen, nobody would find the settings. */}
        <NavSecondary current={current} className="p-0" />
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
