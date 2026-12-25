import { InboxIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInbox } from "@/hooks/use-inbox";
import { t } from "@/lib/i18n";
import { AccountMenu, useOwnActor } from "./account-menu";
import { LinkButton } from "./link-button";
import { NewCount } from "./new-count";
import { Person } from "./presence";

/** What is about oneself, at the top right of the tabs of a phone: what is new, and the account. */
export function OwnCorner() {
  const user = useOwnActor();
  const count = useInbox().items.length;
  return (
    <div className="flex shrink-0 items-center gap-2 md:hidden">
      <LinkButton
        variant="ghost"
        size="icon"
        className="glass relative"
        href="/inbox"
        aria-label={t("Inbox")}
      >
        <InboxIcon />
        {count > 0 && (
          <NewCount count={count} className="absolute -top-1 -right-1 h-4.5 min-w-4.5 px-1" />
        )}
      </LinkButton>
      {user && (
        <AccountMenu
          side="bottom"
          trigger={<Button variant="ghost" size="icon" className="glass" aria-label={user.name} />}
        >
          <Person actor={user} size="default" />
        </AccountMenu>
      )}
    </div>
  );
}
