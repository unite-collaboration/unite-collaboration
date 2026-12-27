import {
  AppWindowIcon,
  ArrowLeftRightIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  UserIcon,
} from "lucide-react";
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
import { useOwnActor } from "@/hooks/use-own-actor";
import { appLink, canOpenApp, isInApp, showAccounts } from "@/lib/app";
import { foldedButton } from "@/lib/folded";
import { t } from "@/lib/i18n";
import { type PlaceName, places, secondary } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Person } from "./presence";
import { SignOutDialog, useSignOut } from "./sign-out-dialog";

/** Who is signed in, and behind it whatever is seldom needed. */
export function NavUser({ current }: { current: PlaceName }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const user = useOwnActor();
  const signOut = useSignOut();
  if (!user) return null;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                // As these places are in here, it says where somebody is.
                isActive={secondary.includes(current)}
                className={cn(
                  "aria-expanded:bg-muted group-data-[collapsible=icon]:justify-center",
                  foldedButton,
                )}
              />
            }
          >
            <Person actor={user} size="default" />
            <span className="flex-1 truncate font-medium group-data-[collapsible=icon]:sr-only">
              {user.name}
            </span>
            <ChevronsUpDownIcon className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              {/* Leads to everything else about this person. */}
              <DropdownMenuItem render={<a href="/settings/account" />}>
                <UserIcon />
                {t("Account")}
              </DropdownMenuItem>
              {secondary.map((name) => {
                const { title, icon: Icon } = places[name];
                return (
                  <DropdownMenuItem
                    key={name}
                    render={
                      <a href={`/${name}`} aria-current={name === current ? "page" : undefined} />
                    }
                  >
                    <Icon />
                    {title}
                  </DropdownMenuItem>
                );
              })}
              {canOpenApp() && (
                <DropdownMenuItem onClick={() => location.assign(appLink())}>
                  <AppWindowIcon />
                  {t("Open in the app")}
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {isInApp() && (
                <DropdownMenuItem
                  onClick={() => {
                    // Whoever comes back wants to see the page.
                    setOpenMobile(false);
                    showAccounts();
                  }}
                >
                  <ArrowLeftRightIcon />
                  {t("Switch account")}
                </DropdownMenuItem>
              )}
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
