import { LayersIcon, SearchIcon } from "lucide-react";
import { type ComponentProps, useEffect } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useConversations } from "@/hooks/use-conversations";
import { useInbox } from "@/hooks/use-inbox";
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
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<a href="#/today" />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <LayersIcon className="size-4" />
              </div>
              <span className="truncate font-medium">unite</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0">
        <SidebarGroup className="pt-0 pb-1">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton variant="outline" tooltip="Search" onClick={onSearch}>
                  <SearchIcon />
                  <span>Search</span>
                  <kbd className="ml-auto text-muted-foreground text-xs">
                    {/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"}
                  </kbd>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <NavMain current={current} news={news} />
      </SidebarContent>
      <SidebarFooter>
        <NavSecondary current={current} className="p-0" />
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
