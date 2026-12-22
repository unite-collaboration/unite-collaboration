import {
  type Actor,
  type InvitationDetails,
  linkPages,
  MIN_PASSWORD_LENGTH,
  type NewPasskey,
  type NewWayIn,
} from "@unite/contracts";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { accountApi } from "./account";
import { LabeledInput, Message, onSubmit } from "./form";
import { passkeyApi, passkeysWork } from "./passkeys";
import { Entrance } from "./sign-in";
import { useAction } from "./use-action";

interface LinkProps {
  token: string;
  onSignIn: (actor: Actor) => void;
}

const pages: Record<string, (props: LinkProps) => React.ReactNode> = {
  [linkPages.invitation]: Join,
  [linkPages.resetPassword]: StartOver,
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
              : "You are invited to work together."}
          </p>
          <ChooseWayIn
            label="Join"
            makePasskey={({ name = "" }) => passkeyApi.forInvitation(token, name)}
            onChoose={async (wayIn, { name = "" }) => {
              const actor = await accountApi.join({ token, name, ...wayIn });
              goOn();
              onSignIn(actor);
            }}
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
          </ChooseWayIn>
        </>
      )}
    </Entrance>
  );
}

function StartOver({ token }: LinkProps) {
  const [done, setDone] = useState(false);
  if (done) return <Done text="From now on you sign in with what you have just chosen." />;
  return (
    <Entrance title="Get back into unite">
      <p>
        Choose how you want to sign in. Your old password and passkeys then no longer work, and you
        are signed out everywhere.
      </p>
      <ChooseWayIn
        label="Continue"
        makePasskey={() => passkeyApi.forReset(token)}
        onChoose={async (wayIn) => {
          await accountApi.startOver(token, wayIn);
          setDone(true);
        }}
      />
    </Entrance>
  );
}

interface ChooseWayInProps {
  label: string;
  /** What else has to be filled in. */
  children?: React.ReactNode;
  makePasskey: (values: Record<string, string>) => Promise<NewPasskey>;
  onChoose: (wayIn: NewWayIn, values: Record<string, string>) => Promise<void>;
}

/** A passkey, or a password for whoever prefers one or has no device for the other. */
function ChooseWayIn({ label, children, makePasskey, onChoose }: ChooseWayInProps) {
  const [withPassword, setWithPassword] = useState(!passkeysWork());
  const action = useAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={onSubmit(action, async (values) =>
        onChoose(
          withPassword ? { password: values.newPassword } : { passkey: await makePasskey(values) },
          values,
        ),
      )}
    >
      {children}
      {withPassword ? (
        <NewPassword />
      ) : (
        <p className="text-muted-foreground text-xs">
          With a passkey, you sign in with your face, your finger or the PIN of your device. There
          is nothing to remember, and nothing that somebody could steal from this server.
        </p>
      )}
      <Message message={action.message} />
      <Button type="submit" disabled={action.busy}>
        {label} with a {withPassword ? "password" : "passkey"}
      </Button>
      {passkeysWork() && (
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={() => setWithPassword(!withPassword)}
        >
          Use a {withPassword ? "passkey" : "password"} instead
        </Button>
      )}
    </form>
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
