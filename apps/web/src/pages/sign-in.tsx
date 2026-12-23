import type { Actor, SignInProblem } from "@unite/contracts";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect } from "react";
import { Entrance } from "@/components/entrance";
import { Message } from "@/components/form";
import { GoogleLogo } from "@/components/google-logo";
import { LinkButton } from "@/components/link-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldDescription } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { comeBack, goToGoogle, rememberedActor, SIGN_IN, wasErased } from "@/lib/session";

const problems: Record<SignInProblem, string> = {
  cancelled: "You did not finish at Google, so nothing has changed.",
  "not-a-member":
    "This Google account cannot join here. Choose the one of your company, or ask whoever runs this server.",
  disabled: "Your access was taken away. Ask whoever runs this server.",
  "other-account":
    "This is not the Google account you use here. Choose the other one, or ask whoever runs this server.",
  expired: "That took too long. Try again.",
  "too-many": "Too many attempts. Try again in a quarter of an hour.",
  unavailable: "Signing in with Google does not work right now. Try again later.",
};

/** `problem` is why it did not work a moment ago. */
export function SignIn({ problem }: { problem?: string | undefined }) {
  return (
    <Entrance title="Sign in to unite" description="Use the Google account of your company.">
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
            You are signed out, and the copy of the workspace on this device was removed.
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-3">
        <LinkButton href={SIGN_IN} onClick={goToGoogle}>
          <GoogleLogo />
          Sign in with Google
        </LinkButton>
        {problem && rememberedActor() && (
          <LinkButton variant="link" size="sm" href="#/today">
            Back
          </LinkButton>
        )}
        <FieldDescription className="text-center">
          Google also asks whether unite may read your emails and calendars and create events. That
          is up to you.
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
    <Entrance title="Almost there">
      <Message message={message} />
      <LinkButton href={SIGN_IN} onClick={goToGoogle}>
        Try again
      </LinkButton>
    </Entrance>
  );
}
