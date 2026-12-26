import { type ComponentProps, useEffect } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { useNews } from "@/hooks/use-news";
import { placeOf } from "@/lib/navigation";
import { useAddress, useRoute } from "@/lib/route";
import { NavMain } from "./nav-main";
import { NavPersonal } from "./nav-personal";
import { NavUser } from "./nav-user";

/** After the block `sidebar-07` of shadcn, with a row of icons at the top. */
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
      {/* As high as the header of the page beside it, or as high as it needs where they are one below the other. */}
      <SidebarHeader className="min-h-16 justify-center pl-2.5 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:pt-4 pointer-coarse:group-data-[collapsible=icon]:pt-2.5">
        <NavPersonal current={current} news={news} onSearch={onSearch} />
      </SidebarHeader>
      <SidebarSeparator className="mx-5 mb-3 data-horizontal:w-auto group-data-[collapsible=icon]:mx-3 group-data-[collapsible=icon]:mb-1 pointer-coarse:group-data-[collapsible=icon]:mb-2.5" />
      {/* Folded, it scrolls as well: otherwise the last places are out of reach on a small screen. */}
      <SidebarContent className="gap-0 group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto">
        <NavMain current={current} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser current={current} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
