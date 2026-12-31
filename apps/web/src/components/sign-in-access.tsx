import type { Account } from "@unite/contracts";
import { CheckIcon } from "lucide-react";
import { useAction } from "@/hooks/use-action";
import { useLoaded } from "@/hooks/use-loaded";
import { t } from "@/lib/i18n";
import { connectAt, goToProvider, loadProviders } from "@/lib/session";
import { Message } from "./form";
import { LinkButton } from "./link-button";
import { ProviderLogo } from "./provider-logo";
import { SettingsCard } from "./settings-card";
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "./ui/item";

/** With which accounts somebody signs in. unite may do nothing else with them. */
export function SignInAccess({ account }: { account: Account | null }) {
  const action = useAction();
  const [providers] = useLoaded(loadProviders, action);
  const connected = account?.providers ?? [];
  return (
    <SettingsCard
      title={t("Signing in")}
      description={
        account && connected.length
          ? t("You are {email}. unite uses these accounts only to sign you in.", {
              email: account.email,
            })
          : t("Connect an account while you are still signed in here.")
      }
    >
      {providers && (
        <ItemGroup>
          {providers.map((provider) => (
            <Item key={provider.kind} role="listitem" size="xs" className="px-0">
              <ItemMedia className="*:size-4">
                <ProviderLogo kind={provider.kind} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{provider.name}</ItemTitle>
              </ItemContent>
              <ItemActions>
                {connected.includes(provider.kind) ? (
                  <span className="flex items-center gap-1.5 text-muted-foreground text-sm">
                    <CheckIcon className="size-4" />
                    {t("Connected")}
                  </span>
                ) : (
                  <LinkButton
                    variant="outline"
                    size="sm"
                    href={connectAt(provider)}
                    aria-label={t("Connect {name}", { name: provider.name })}
                    onClick={goToProvider}
                  >
                    {t("Connect")}
                  </LinkButton>
                )}
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
      <Message message={action.message} />
    </SettingsCard>
  );
}
