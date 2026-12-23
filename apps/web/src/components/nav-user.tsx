import {
  BellIcon,
  BotIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  SunMoonIcon,
  UserIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useActors } from "@/hooks/use-sync";
import { nameOfOption } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { setTheme, type Theme, themes, useTheme } from "@/lib/theme";
import { Person } from "./presence";
import { SignOutDialog, useSignOut } from "./sign-out-dialog";

const items = [
  { title: t("Account"), href: "#/settings/account", icon: UserIcon },
  { title: t("Notifications"), href: "#/settings/notifications", icon: BellIcon },
  { title: t("Your Claude"), href: "#/settings/claude", icon: BotIcon },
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
              <ThemeMenu />
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => void signOut.ask()}>
                <LogOutIcon />
                {t("Sign out")}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <SignOutDialog {...signOut} />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function ThemeMenu() {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <SunMoonIcon />
        {t("Theme")}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={useTheme()}
          onValueChange={(theme) => setTheme(theme as Theme)}
        >
          {themes.map((theme) => (
            <DropdownMenuRadioItem key={theme} value={theme}>
              {nameOfOption(theme)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
