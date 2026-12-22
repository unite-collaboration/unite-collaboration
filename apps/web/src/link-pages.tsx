import {
  type Actor,
  type InvitationDetails,
  linkPages,
  MIN_PASSWORD_LENGTH,
} from "@unite/contracts";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { accountApi } from "./account";
import { LabeledInput, Message, onSubmit } from "./form";
import { Entrance } from "./sign-in";
import { useAction } from "./use-action";

interface LinkProps {
  token: string;
  onSignIn: (actor: Actor) => void;
}

const pages: Record<string, (props: LinkProps) => React.ReactNode> = {
  [linkPages.invitation]: Join,
  [linkPages.resetPassword]: ResetPassword,
  [linkPages.confirmPassword]: ({ token }) => (
    <Confirm
      title="Confirm your new password"
      text="From now on you sign in with the new password. You will be signed out on your other devices."
      confirm={() => accountApi.confirmPassword(token)}
    />
  ),
  [linkPages.confirmEmail]: ({ token }) => (
    <Confirm
      title="Confirm your new email address"
      text="From now on you sign in with this address."
      confirm={() => accountApi.confirmEmail(token)}
    />
  ),
};

/** Where the links in emails lead. They work whether somebody is signed in here or not. */
export const isLinkPage = (section: string | undefined) =>
  section !== undefined && section in pages;

export function LinkPage({ section, ...props }: LinkProps & { section: string }) {
  const Page = pages[section];
  return Page ? <Page {...props} /> : null;
}

const goOn = () => {
  // Also takes the link out of the history of the browser.
  location.replace("#/tasks");
};

export function NewPassword({ label = "Password" }: { label?: string }) {
  return (
    <>
      <LabeledInput
        label={label}
        name="newPassword"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={200}
        aria-describedby="password-hint"
      />
      <p id="password-hint" className="text-muted-foreground text-xs">
        At least {MIN_PASSWORD_LENGTH} characters. A few words in a row are good, your name is not.
      </p>
    </>
  );
}

function Join({ token, onSignIn }: LinkProps) {
  const [invitation, setInvitation] = useState<InvitationDetails>();
  const opening = useAction();
  const action = useAction();
  const { run } = opening;
  useEffect(() => {
    void run(async () => setInvitation(await accountApi.openInvitation(token)));
  }, [run, token]);

  return (
    <Entrance title="Join unite">
      <Message message={opening.message} />
      {invitation && (
        <>
          <p>
            {invitation.invitedBy
              ? `${invitation.invitedBy} invites you to work together.`
              : "Choose a password to begin."}
          </p>
          <form
            className="grid gap-3"
            onSubmit={onSubmit(action, async ({ name = "", newPassword = "" }) => {
              const actor = await accountApi.join({ token, name, password: newPassword });
              goOn();
              onSignIn(actor);
            })}
          >
            <LabeledInput
              label="Email address"
              name="email"
              type="email"
              autoComplete="username"
              readOnly
              value={invitation.email}
            />
            <LabeledInput
              label="Your name"
              name="name"
              autoComplete="name"
              maxLength={100}
              defaultValue={invitation.name}
            />
            <NewPassword />
            <Message message={action.message} />
            <Button type="submit" disabled={action.busy}>
              Join
            </Button>
          </form>
        </>
      )}
    </Entrance>
  );
}

function ResetPassword({ token }: LinkProps) {
  const [done, setDone] = useState(false);
  const action = useAction();
  if (done) return <Done text="Your new password counts from now on." />;
  return (
    <Entrance title="Set a new password">
      <form
        className="grid gap-3"
        onSubmit={onSubmit(action, async ({ newPassword = "" }) => {
          await accountApi.resetPassword(token, newPassword);
          setDone(true);
        })}
      >
        <NewPassword label="New password" />
        <Message message={action.message} />
        <Button type="submit" disabled={action.busy}>
          Save
        </Button>
      </form>
    </Entrance>
  );
}

interface ConfirmProps {
  title: string;
  text: string;
  confirm: () => Promise<void>;
}

/** Asks for a click: programs that check emails open every link in them. */
function Confirm({ title, text, confirm }: ConfirmProps) {
  const [done, setDone] = useState(false);
  const action = useAction();
  if (done) return <Done text="Done." />;
  return (
    <Entrance title={title}>
      <p>{text}</p>
      <Message message={action.message} />
      <Button
        disabled={action.busy}
        onClick={() =>
          action.run(async () => {
            await confirm();
            setDone(true);
          })
        }
      >
        Confirm
      </Button>
    </Entrance>
  );
}

function Done({ text }: { text: string }) {
  return (
    <Entrance title="unite">
      <p role="status">{text}</p>
      <Button onClick={goOn}>Continue</Button>
    </Entrance>
  );
}
