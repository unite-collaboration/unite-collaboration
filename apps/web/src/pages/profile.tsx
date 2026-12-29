import { AppWindowIcon, ArrowLeftRightIcon, LogOutIcon } from "lucide-react";
import { MenuEntry, MenuList } from "@/components/menu-list";
import { NewCount } from "@/components/new-count";
import { Page } from "@/components/page";
import { Person } from "@/components/presence";
import { SignOutDialog, useSignOut } from "@/components/sign-out-dialog";
import { useInbox } from "@/hooks/use-inbox";
import { useOwnActor } from "@/hooks/use-own-actor";
import { appLink, canOpenApp, isInApp, showAccounts } from "@/lib/app";
import { t } from "@/lib/i18n";
import { places } from "@/lib/navigation";
import { settingsGroups } from "./settings";

/** What is about oneself, on a phone: what is new, the settings, the trash and the account. */
export function ProfilePage() {
  const user = useOwnActor();
  const count = useInbox().items.length;
  const signOut = useSignOut();
  return (
    <Page title={places.profile.title} layout="narrow">
      {user && (
        <div className="flex items-center gap-3 px-1">
          <Person actor={user} size="lg" />
          <p className="min-w-0 truncate font-medium text-lg">{user.name}</p>
        </div>
      )}
      <MenuList>
        <MenuEntry {...places.inbox} href="/inbox">
          {count > 0 && <NewCount count={count} />}
        </MenuEntry>
      </MenuList>
      {settingsGroups.map(({ title, sections }, index) => (
        // Here, nothing else says that these are the settings.
        <MenuList key={title} title={index === 0 ? t("Settings") : title}>
          {sections.map(({ id, title, icon }) => (
            <MenuEntry key={id} title={title} icon={icon} href={`/settings/${id}`} />
          ))}
        </MenuList>
      ))}
      <MenuList>
        <MenuEntry {...places.trash} href="/trash" />
      </MenuList>
      <MenuList>
        {canOpenApp() && (
          <MenuEntry
            icon={AppWindowIcon}
            title={t("Open in the app")}
            onClick={() => location.assign(appLink())}
          />
        )}
        {isInApp() && (
          <MenuEntry icon={ArrowLeftRightIcon} title={t("Switch account")} onClick={showAccounts} />
        )}
        <MenuEntry
          icon={LogOutIcon}
          title={t("Sign out")}
          isDestructive
          onClick={() => void signOut.ask()}
        />
      </MenuList>
      <SignOutDialog {...signOut} />
    </Page>
  );
}
