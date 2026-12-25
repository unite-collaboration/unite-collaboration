import { ChevronsUpDownIcon } from "lucide-react";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { AccountMenu, useOwnActor } from "./account-menu";
import { Person } from "./presence";

export function NavUser() {
  const user = useOwnActor();
  if (!user) return null;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <AccountMenu
          side="right"
          trigger={<SidebarMenuButton size="lg" className="aria-expanded:bg-muted" />}
        >
          <Person actor={user} size="default" />
          <span className="flex-1 truncate font-medium">{user.name}</span>
          <ChevronsUpDownIcon className="ml-auto size-4" />
        </AccountMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
