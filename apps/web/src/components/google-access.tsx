import type { Account, GooglePermission } from "@unite/contracts";
import { CalendarIcon, CheckIcon, type LucideIcon, MailIcon, VideoIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { goToGoogle, SIGN_IN_AGAIN } from "@/lib/session";
import { GoogleLogo } from "./google-logo";
import { LinkButton } from "./link-button";
import { SettingsCard } from "./settings-card";

const permissions: Record<GooglePermission, { title: string; icon: LucideIcon }> = {
  read_mail: { title: "Read your emails", icon: MailIcon },
  read_calendars: { title: "Read your calendars", icon: CalendarIcon },
  write_events: { title: "Create events, with Google Meet", icon: VideoIcon },
};

/** With which Google account somebody signs in, and what unite may do with it. */
export function GoogleAccess({ account }: { account: Account | null }) {
  const allowed = account?.permissions;
  const isComplete = allowed?.length === Object.keys(permissions).length;
  return (
    <SettingsCard
      title="Your Google account"
      description={
        allowed
          ? `You sign in with ${account?.email}, and your name comes from there. You decide what else unite may do with it. So far, nothing here uses it yet.`
          : "From now on, everybody signs in with Google. Connect your account while you are still signed in here."
      }
    >
      {allowed && (
        <ItemGroup>
          {Object.entries(permissions).map(([name, { title, icon: Icon }]) => {
            const isAllowed = allowed.includes(name as GooglePermission);
            return (
              <Item key={name} role="listitem" variant="outline" size="sm">
                <ItemMedia variant="icon">
                  <Icon />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{title}</ItemTitle>
                  <ItemDescription className="sr-only">
                    {isAllowed ? "Allowed" : "Not allowed"}
                  </ItemDescription>
                </ItemContent>
                <ItemActions aria-hidden="true">
                  <Badge variant={isAllowed ? "secondary" : "outline"}>
                    {isAllowed && <CheckIcon data-icon="inline-start" />}
                    {isAllowed ? "Allowed" : "Not allowed"}
                  </Badge>
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      )}
      <div className="flex flex-wrap gap-2">
        {!isComplete && (
          <LinkButton href={SIGN_IN_AGAIN} onClick={goToGoogle}>
            <GoogleLogo />
            {allowed ? "Allow the rest" : "Connect Google"}
          </LinkButton>
        )}
        {allowed && (
          <LinkButton
            variant="outline"
            href="https://myaccount.google.com/connections"
            target="_blank"
            rel="noreferrer"
          >
            Take back at Google
          </LinkButton>
        )}
      </div>
    </SettingsCard>
  );
}
