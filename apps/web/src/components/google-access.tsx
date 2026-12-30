import type { Account } from "@unite/contracts";
import { t } from "@/lib/i18n";
import { goToGoogle, SIGN_IN_AGAIN } from "@/lib/session";
import { GoogleLogo } from "./google-logo";
import { LinkButton } from "./link-button";
import { SettingsCard } from "./settings-card";

/** With which Google account somebody signs in. unite may do nothing else with it. */
export function GoogleAccess({ account }: { account: Account | null }) {
  return (
    <SettingsCard
      title={t("Your Google account")}
      description={
        account?.hasGoogle
          ? t("Connected as {email}. unite uses it only to sign you in.", { email: account.email })
          : t(
              "From now on, everybody signs in with Google. Connect your account while you are still signed in here.",
            )
      }
    >
      {!account?.hasGoogle && (
        <LinkButton href={SIGN_IN_AGAIN} onClick={goToGoogle}>
          <GoogleLogo />
          {t("Connect Google")}
        </LinkButton>
      )}
    </SettingsCard>
  );
}
