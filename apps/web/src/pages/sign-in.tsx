import { type Actor, type SignInProblem, signInPages } from "@unite/contracts";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect } from "react";
import { Entrance } from "@/components/entrance";
import { Message } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { ProviderLogo } from "@/components/provider-logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { useLoaded } from "@/hooks/use-loaded";
import { isInApp, showAccounts } from "@/lib/app";
import { t } from "@/lib/i18n";
import {
  comeBack,
  goToProvider,
  loadProviders,
  rememberedActor,
  signInAt,
  wasErased,
} from "@/lib/session";

const problems: Record<SignInProblem, string> = {
  cancelled: t("You did not finish signing in, so nothing has changed."),
  "not-a-member": t(
    "This account cannot join here. Choose the one of your company, or ask whoever runs this server.",
  ),
  disabled: t("Your access was taken away. Ask whoever runs this server."),
  "other-account": t(
    "This is not the account you use here. Choose the other one, or ask whoever runs this server.",
  ),
  "signs-in-elsewhere": t(
    "You have signed in another way so far. Do that again, then connect this one in the settings under Account.",
  ),
  "unconfirmed-email": t(
    "Your email address is not confirmed there. Confirm it, or ask whoever runs this server.",
  ),
  expired: t("That took too long. Try again."),
  "too-many": t("Too many attempts. Try again in a quarter of an hour."),
  unavailable: t("Signing in does not work right now. Try again later."),
};

/** `problem` is why it did not work a moment ago. */
export function SignIn({ problem }: { problem?: string | undefined }) {
  return (
    <Entrance title={t("Sign in to unite")} description={t("Use the account of your company.")}>
      {problem && (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon />
          <AlertDescription>
            {Object.hasOwn(problems, problem)
              ? problems[problem as SignInProblem]
              : problems.unavailable}
          </AlertDescription>
        </Alert>
      )}
      {!problem && wasErased() && (
        <Alert role="status">
          <InfoIcon />
          <AlertDescription>
            {t("You are signed out, and the copy of the workspace on this device was removed.")}
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-3">
        <ProviderButtons />
        {problem && rememberedActor() && (
          <LinkButton variant="link" size="sm" href="/today">
            {t("Back")}
          </LinkButton>
        )}
        {isInApp() && (
          <Button variant="link" size="sm" onClick={showAccounts}>
            {t("Another server or account")}
          </Button>
        )}
      </div>
    </Entrance>
  );
}

function ProviderButtons() {
  const action = useAction();
  const [providers, reload] = useLoaded(loadProviders, action);
  if (!providers) {
    if (!action.message) return null;
    return (
      <>
        <Message message={action.message} />
        <Button variant="outline" disabled={action.busy} onClick={() => void action.run(reload)}>
          {t("Try again")}
        </Button>
      </>
    );
  }
  return providers.map((provider, index) => (
    <LinkButton
      key={provider.kind}
      variant={index ? "outline" : "default"}
      href={signInAt(provider)}
      onClick={goToProvider}
    >
      <ProviderLogo kind={provider.kind} />
      {t("Sign in with {name}", { name: provider.name })}
    </LinkButton>
  ));
}

/** Where the provider leads back to. The device learns here who signed in, and goes on where they were. */
export function SignedIn({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const { run, message } = useAction();
  useEffect(() => void run(async () => onSignIn(await comeBack())), [run, onSignIn]);
  if (!message) return null;
  return (
    <Entrance title={t("Almost there")}>
      <Message message={message} />
      <LinkButton href={`/${signInPages.failed}`}>{t("Try again")}</LinkButton>
    </Entrance>
  );
}
