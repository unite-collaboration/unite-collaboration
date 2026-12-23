import type { Actor } from "@unite/contracts";
import { InfoIcon, KeyRoundIcon } from "lucide-react";
import { useState } from "react";
import { Entrance } from "@/components/entrance";
import { ActionButton, LabeledInput, Message, onSubmit } from "@/components/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldSeparator } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { accountApi } from "@/lib/account";
import { passkeyApi, passkeysWork } from "@/lib/passkeys";
import { signIn, wasErased } from "@/lib/session";

export function SignIn({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const [forgot, setForgot] = useState(false);
  const action = useAction();
  if (forgot) return <GetBackIn onBack={() => setForgot(false)} />;
  return (
    <Entrance title="Sign in to unite" description="Your workspace is waiting for you.">
      {wasErased() && (
        <Alert role="status">
          <InfoIcon />
          <AlertDescription>
            You are signed out, and the copy of the workspace on this device was removed.
          </AlertDescription>
        </Alert>
      )}
      <form
        onSubmit={onSubmit(action, async ({ email = "", password = "" }) => {
          onSignIn(await signIn(email, password));
        })}
      >
        <FieldGroup>
          {passkeysWork() && (
            <>
              <Field>
                <Button
                  type="button"
                  disabled={action.busy}
                  onClick={() => action.run(async () => onSignIn(await passkeyApi.signIn()))}
                >
                  <KeyRoundIcon data-icon="inline-start" />
                  Sign in with a passkey
                </Button>
              </Field>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                or
              </FieldSeparator>
            </>
          )}
          <LabeledInput label="Email address" name="email" type="email" autoComplete="username" />
          <LabeledInput
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
          />
          <Message message={action.message} />
          <Field>
            <ActionButton
              type="submit"
              variant={passkeysWork() ? "outline" : "default"}
              busy={action.busy}
            >
              Sign in with a password
            </ActionButton>
            <Button type="button" variant="link" size="sm" onClick={() => setForgot(true)}>
              I cannot sign in
            </Button>
          </Field>
        </FieldGroup>
      </form>
    </Entrance>
  );
}

function GetBackIn({ onBack }: { onBack: () => void }) {
  const action = useAction();
  return (
    <Entrance
      title="Get back in"
      description="You get an email with a link, and choose a new passkey or password. What you signed in with before then no longer works."
    >
      <form
        onSubmit={onSubmit(action, async ({ email = "" }) => {
          await accountApi.forgotPassword(email);
          return "If there is an account with this address, an email is on its way.";
        })}
      >
        <FieldGroup>
          <LabeledInput label="Email address" name="email" type="email" autoComplete="username" />
          <Message message={action.message} />
          <Field>
            <ActionButton type="submit" busy={action.busy}>
              Send me a link
            </ActionButton>
            <Button type="button" variant="link" size="sm" onClick={onBack}>
              Back
            </Button>
          </Field>
        </FieldGroup>
      </form>
    </Entrance>
  );
}
