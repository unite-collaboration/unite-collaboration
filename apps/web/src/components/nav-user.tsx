import { BellIcon, BotIcon, ChevronsUpDownIcon, LogOutIcon, UserIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Person } from "../presence";
import { rememberedActor } from "../session";
import { useActors } from "../use-sync";
import { SignOutDialog, useSignOut } from "./sign-out-dialog";

const items = [
  { title: "Account", href: "#/settings/account", icon: UserIcon },
  { title: "Notifications", href: "#/settings/notifications", icon: BellIcon },
  { title: "Your Claude", href: "#/settings/claude", icon: BotIcon },
];

export function NavUser() {
  const { isMobile } = useSidebar();
  const remembered = rememberedActor();
  const user = useActors().find(({ id }) => id === remembered?.id) ?? remembered;
  const signOut = useSignOut();
  if (!user) return null;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<SidebarMenuButton size="lg" className="aria-expanded:bg-muted" />}
          >
            <Person actor={user} size="default" />
            <span className="flex-1 truncate font-medium">{user.name}</span>
            <ChevronsUpDownIcon className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              {items.map(({ title, href, icon: Icon }) => (
                <DropdownMenuItem key={href} render={<a href={href} />}>
                  <Icon />
                  {title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => void signOut.ask()}>
                <LogOutIcon />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <SignOutDialog {...signOut} />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
