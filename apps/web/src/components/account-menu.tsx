import { AppWindowIcon, ArrowLeftRightIcon, LogOutIcon, UserIcon } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useActors } from "@/hooks/use-sync";
import { appLink, canOpenApp, isInApp, showAccounts } from "@/lib/app";
import { t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { SignOutDialog, useSignOut } from "./sign-out-dialog";

/** Who is signed in here. */
export function useOwnActor() {
  const remembered = rememberedActor();
  return useActors().find(({ id }) => id === remembered?.id) ?? remembered;
}

interface AccountMenuProps {
  /** The button that opens it. */
  trigger: ReactElement;
  side: ComponentProps<typeof DropdownMenuContent>["side"];
  children: ReactNode;
}

/** What somebody can do about their own account: in the sidebar, and at the top right of a phone. */
export function AccountMenu({ trigger, side, children }: AccountMenuProps) {
  const signOut = useSignOut();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={trigger}>{children}</DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-56" side={side} align="end" sideOffset={4}>
          <DropdownMenuGroup>
            {/* Leads to everything else about this person. */}
            <DropdownMenuItem render={<a href="/settings/account" />}>
              <UserIcon />
              {t("Account")}
            </DropdownMenuItem>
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
              <DropdownMenuItem onClick={showAccounts}>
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
    </>
  );
}
