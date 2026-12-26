import type { Account, GooglePermission } from "@unite/contracts";
import { CalendarIcon, CheckIcon, type LucideIcon, MailIcon, VideoIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/hooks/use-action";
import { accountApi } from "@/lib/account";
import { t } from "@/lib/i18n";
import { goToGoogle, SIGN_IN_AGAIN } from "@/lib/session";
import { Message } from "./form";
import { GoogleLogo } from "./google-logo";
import { LinkButton } from "./link-button";
import { SettingsCard } from "./settings-card";

const permissions: Record<GooglePermission, { title: string; icon: LucideIcon }> = {
  read_mail: { title: t("Read your emails"), icon: MailIcon },
  read_calendars: { title: t("Read your calendars"), icon: CalendarIcon },
  write_events: { title: t("Create events, with Google Meet"), icon: VideoIcon },
};

interface GoogleAccessProps {
  account: Account | null;
  onChange: () => Promise<void>;
}

/** With which Google account somebody signs in, and what unite may do with it. */
export function GoogleAccess({ account, onChange }: GoogleAccessProps) {
  const action = useAction();
  const allowed = account?.permissions;
  const isComplete = allowed?.length === Object.keys(permissions).length;
  return (
    <SettingsCard
      title={t("Your Google account")}
      description={
        allowed
          ? t(
              "You sign in with {email}, and your name comes from there. You decide what else unite may do with it. Emails and appointments with a customer are then on the page of that contact or company. They stay at Google, and nothing of them is stored here.",
              { email: account?.email ?? "" },
            )
          : t(
              "From now on, everybody signs in with Google. Connect your account while you are still signed in here.",
            )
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
                    {isAllowed ? t("Allowed") : t("Not allowed")}
                  </ItemDescription>
                </ItemContent>
                <ItemActions aria-hidden="true">
                  <Badge variant={isAllowed ? "secondary" : "outline"}>
                    {isAllowed && <CheckIcon data-icon="inline-start" />}
                    {isAllowed ? t("Allowed") : t("Not allowed")}
                  </Badge>
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      )}
      {allowed?.some((each) => each !== "write_events") && (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="shares-correspondence">
              {t("Share emails and appointments with customers")}
            </FieldLabel>
            <FieldDescription>
              {t(
                "Then everybody here sees them at the contact or company: subject, first lines and time, from everyone whose address is entered there. Emails with the label “Private” and private appointments never.",
              )}
            </FieldDescription>
          </FieldContent>
          <Switch
            id="shares-correspondence"
            checked={account?.sharesCorrespondence ?? false}
            disabled={action.busy}
            onCheckedChange={(sharesCorrespondence) =>
              void action.run(() => accountApi.change({ sharesCorrespondence }).then(onChange))
            }
          />
        </Field>
      )}
      <Message message={action.message} />
      <div className="flex flex-wrap gap-2">
        {!isComplete && (
          <LinkButton href={SIGN_IN_AGAIN} onClick={goToGoogle}>
            <GoogleLogo />
            {allowed ? t("Allow the rest") : t("Connect Google")}
          </LinkButton>
        )}
        {allowed && (
          <LinkButton
            variant="outline"
            href="https://myaccount.google.com/connections"
            target="_blank"
            rel="noreferrer"
          >
            {t("Take back at Google")}
          </LinkButton>
        )}
      </div>
    </SettingsCard>
  );
}
