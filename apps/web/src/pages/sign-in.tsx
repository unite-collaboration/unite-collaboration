import type { Actor, SignInProblem } from "@unite/contracts";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect } from "react";
import { Entrance } from "@/components/entrance";
import { Message } from "@/components/form";
import { GoogleLogo } from "@/components/google-logo";
import { LinkButton } from "@/components/link-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldDescription } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { isInApp, showAccounts } from "@/lib/app";
import { t } from "@/lib/i18n";
import { comeBack, goToGoogle, rememberedActor, SIGN_IN, wasErased } from "@/lib/session";

const problems: Record<SignInProblem, string> = {
  cancelled: t("You did not finish at Google, so nothing has changed."),
  "not-a-member": t(
    "This Google account cannot join here. Choose the one of your company, or ask whoever runs this server.",
  ),
  disabled: t("Your access was taken away. Ask whoever runs this server."),
  "other-account": t(
    "This is not the Google account you use here. Choose the other one, or ask whoever runs this server.",
  ),
  expired: t("That took too long. Try again."),
  "too-many": t("Too many attempts. Try again in a quarter of an hour."),
  unavailable: t("Signing in with Google does not work right now. Try again later."),
};

/** `problem` is why it did not work a moment ago. */
export function SignIn({ problem }: { problem?: string | undefined }) {
  return (
    <Entrance
      title={t("Sign in to unite")}
      description={t("Use the Google account of your company.")}
    >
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
        <LinkButton href={SIGN_IN} onClick={goToGoogle}>
          <GoogleLogo />
          {t("Sign in with Google")}
        </LinkButton>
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
        <FieldDescription className="text-center">
          {t(
            "Google also asks whether unite may read your emails and calendars and create events. That is up to you.",
          )}
        </FieldDescription>
      </div>
    </Entrance>
  );
}

/** Where Google leads back to. The device learns here who signed in, and goes on where they were. */
export function SignedIn({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const { run, message } = useAction();
  useEffect(() => void run(async () => onSignIn(await comeBack())), [run, onSignIn]);
  if (!message) return null;
  return (
    <Entrance title={t("Almost there")}>
      <Message message={message} />
      <LinkButton href={SIGN_IN} onClick={goToGoogle}>
        {t("Try again")}
      </LinkButton>
    </Entrance>
  );
}
