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
import { useNews } from "@/hooks/use-news";
import { t } from "@/lib/i18n";
import { personal, placeOf, secondary } from "@/lib/navigation";
import { useAddress, useRoute } from "@/lib/route";
import { NavIcons } from "./nav-icons";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";

/** After the block `sidebar-07` of shadcn, with the header and the second menu of `sidebar-08`. */
export function AppSidebar({
  onSearch,
  ...props
}: ComponentProps<typeof Sidebar> & { onSearch: () => void }) {
  const { section } = useAddress();
  const route = useRoute();
  const { setOpenMobile } = useSidebar();
  // Where there are tabs instead, only the keyboard opens it, and then it covers the page it leads to.
  useEffect(() => setOpenMobile(false), [route, setOpenMobile]);

  const current = placeOf(section ?? "") ?? "today";
  const news = useNews();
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
      <div className="shrink-0 px-2 pb-2">
        <NavIcons label={t("For you")} names={personal} current={current} news={news} />
      </div>
      {/* Folded, it scrolls as well: otherwise the last places are out of reach on a small screen. */}
      <SidebarContent className="gap-0 group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto">
        <NavMain current={current} />
      </SidebarContent>
      <SidebarFooter>
        {/* Not where the rest scrolls: on a low screen, nobody would find the settings. */}
        <NavIcons label={t("Trash and settings")} names={secondary} current={current} />
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
