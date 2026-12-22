import type { Actor } from "@unite/contracts";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { accountApi } from "./account";
import { LabeledInput, Message, onSubmit } from "./form";
import { signIn, wasErased } from "./session";
import { useAction } from "./use-action";

/** The frame of everything people see before they are in. */
export function Entrance({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-content-center p-6">
      <div className="grid w-80 gap-3 text-sm">
        <h1 className="font-semibold text-xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function SignIn({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const [forgot, setForgot] = useState(false);
  const action = useAction();
  if (forgot) return <ForgotPassword onBack={() => setForgot(false)} />;
  return (
    <Entrance title="Sign in to unite">
      {wasErased() && (
        <p role="status" className="text-muted-foreground">
          You are signed out, and the copy of the workspace on this device was removed.
        </p>
      )}
      <form
        className="grid gap-3"
        onSubmit={onSubmit(action, async ({ email = "", password = "" }) => {
          onSignIn(await signIn(email, password));
        })}
      >
        <LabeledInput label="Email address" name="email" type="email" autoComplete="username" />
        <LabeledInput
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
        />
        <Message message={action.message} />
        <Button type="submit" disabled={action.busy}>
          Sign in
        </Button>
      </form>
      <Button variant="link" size="sm" onClick={() => setForgot(true)}>
        Forgot password
      </Button>
    </Entrance>
  );
}

function ForgotPassword({ onBack }: { onBack: () => void }) {
  const action = useAction();
  return (
    <Entrance title="Forgot password">
      <form
        className="grid gap-3"
        onSubmit={onSubmit(action, async ({ email = "" }) => {
          await accountApi.forgotPassword(email);
          return "If there is an account with this address, an email is on its way.";
        })}
      >
        <LabeledInput label="Email address" name="email" type="email" autoComplete="username" />
        <Message message={action.message} />
        <Button type="submit" disabled={action.busy}>
          Send me a link
        </Button>
      </form>
      <Button variant="link" size="sm" onClick={onBack}>
        Back
      </Button>
    </Entrance>
  );
}
