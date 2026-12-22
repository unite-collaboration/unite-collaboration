import type { Account, DeviceSession, Invitation } from "@unite/contracts";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { accountApi } from "./account";
import { LabeledInput, Message, onSubmit } from "./form";
import { NewPassword } from "./link-pages";
import { rememberedActor } from "./session";
import { type Action, useAction } from "./use-action";
import { usePush } from "./use-push";

interface SectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

function Section({ title, description, children }: SectionProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="grid gap-6">{children}</CardContent>
    </Card>
  );
}

/** Something from the server that is loaded once, and again after a change. */
function useLoaded<T>(load: () => Promise<T>, { run }: Action) {
  const [value, setValue] = useState<T>();
  const reload = useCallback(async () => setValue(await load()), [load]);
  useEffect(() => void run(reload), [run, reload]);
  return [value, reload] as const;
}

export function AccountSettings() {
  const action = useAction();
  const [account, reload] = useLoaded<Account | null>(accountApi.get, action);
  return (
    <>
      <Section title="Your account">
        <form
          className="grid gap-3"
          onSubmit={onSubmit(action, async ({ name = "" }) => {
            await accountApi.change({ name });
            return "Saved.";
          })}
        >
          <LabeledInput
            label="Name"
            name="name"
            autoComplete="name"
            maxLength={100}
            key={rememberedActor()?.name}
            defaultValue={rememberedActor()?.name}
          />
          <Button type="submit" variant="outline" className="justify-self-start">
            Save
          </Button>
        </form>
        <Message message={action.message} />
        {account === null && (
          <p>
            You have no email address and password yet. Whoever runs this server can send you a link
            for them.
          </p>
        )}
        {account && <ChangeEmail account={account} onChange={reload} />}
        {account && <ChangePassword />}
      </Section>
      <Notifications account={account} onChange={reload} />
      <Devices />
      <Invitations />
    </>
  );
}

function ChangeEmail({ account, onChange }: { account: Account; onChange: () => Promise<void> }) {
  const action = useAction();
  return (
    <details>
      <summary className="cursor-pointer">Email address: {account.email}</summary>
      {account.pendingEmail ? (
        <div className="mt-3 grid gap-3">
          <p>
            Waiting for you to confirm {account.pendingEmail}. The link is in an email to that
            address.
          </p>
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={action.busy}
            onClick={() => action.run(() => accountApi.cancelEmail().then(onChange))}
          >
            Keep the old address
          </Button>
        </div>
      ) : (
        <form
          className="mt-3 grid gap-3"
          onSubmit={onSubmit(action, async ({ email = "", currentPassword = "" }) => {
            await accountApi.changeEmail(currentPassword, email);
            await onChange();
          })}
        >
          <LabeledInput label="New email address" name="email" type="email" autoComplete="email" />
          <LabeledInput
            label="Your password"
            id="password-for-email"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
          />
          <Button type="submit" disabled={action.busy} className="justify-self-start">
            Send a link to the new address
          </Button>
        </form>
      )}
      <Message message={action.message} />
    </details>
  );
}

function ChangePassword() {
  const action = useAction();
  return (
    <details>
      <summary className="cursor-pointer">Change password</summary>
      <form
        className="mt-3 grid gap-3"
        onSubmit={onSubmit(action, async ({ currentPassword = "", newPassword = "" }) => {
          await accountApi.changePassword(currentPassword, newPassword);
          return "Almost done: confirm it with the link in the email we have just sent you.";
        })}
      >
        <LabeledInput
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
        />
        <NewPassword label="New password" />
        <Message message={action.message} />
        <Button type="submit" disabled={action.busy} className="justify-self-start">
          Change password
        </Button>
      </form>
    </details>
  );
}

interface NotificationsProps {
  account: Account | null | undefined;
  onChange: () => Promise<void>;
}

function Notifications({ account, onChange }: NotificationsProps) {
  const push = usePush();
  const action = useAction();
  return (
    <Section
      title="Notifications"
      description="What is new in your inbox appears on this device. If you do not open it within an hour, you get an email."
    >
      {push.possible ? (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={push.busy || push.on === undefined}
          onClick={push.toggle}
        >
          {push.on ? "Turn off for this device" : "Turn on for this device"}
        </Button>
      ) : (
        <p>
          This browser cannot show notifications. On an iPhone or iPad, add unite to the home screen
          first and open it there.
        </p>
      )}
      <Message message={push.message} />
      {account && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={account.emailAlerts}
            disabled={action.busy}
            onChange={({ target }) =>
              action.run(() => accountApi.change({ emailAlerts: target.checked }).then(onChange))
            }
          />
          Send me an email about what I have not opened
        </label>
      )}
      <Message message={action.message} />
    </Section>
  );
}

const day = (at: string) => new Date(at).toLocaleDateString([], { dateStyle: "medium" });

/** "Firefox on Windows" says more than what browsers really call themselves. */
function nameOf({ userAgent }: DeviceSession) {
  const find = (names: [string, RegExp][]) => names.find(([, how]) => how.test(userAgent))?.[0];
  const browser = find([
    ["Edge", /Edg/],
    ["Firefox", /Firefox|FxiOS/],
    ["Chrome", /Chrome|CriOS/],
    ["Safari", /Safari/],
  ]);
  const system = find([
    ["iPhone", /iPhone/],
    ["iPad", /iPad/],
    ["Android", /Android/],
    ["Windows", /Windows/],
    ["Mac", /Mac OS/],
    ["Linux", /Linux/],
  ]);
  return [browser, system].filter(Boolean).join(" on ") || userAgent || "Unknown device";
}

function Devices() {
  const action = useAction();
  const [sessions, reload] = useLoaded(accountApi.sessions, action);
  const others = sessions?.filter(({ current }) => !current) ?? [];
  return (
    <Section
      title="Your devices"
      description="Signing out a device also removes its copy of the workspace, as soon as it is online."
    >
      <ul className="grid gap-2">
        {sessions?.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center gap-2">
            <span className="mr-auto">
              {nameOf(session)}
              <span className="block text-muted-foreground text-xs">
                {session.current
                  ? "This device"
                  : `${session.signedOut ? "Signed out by a new password, still has its copy. " : ""}Last used ${day(session.lastUsedAt)}`}
              </span>
            </span>
            {!session.current && (
              <Button
                variant="outline"
                size="sm"
                disabled={action.busy}
                onClick={() => action.run(() => accountApi.revoke(session.id).then(reload))}
              >
                {session.signedOut ? "Remove its copy" : "Sign out"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others.length > 1 && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={action.busy}
          onClick={() => action.run(() => accountApi.revokeOthers().then(reload))}
        >
          Sign out all other devices
        </Button>
      )}
      <Message message={action.message} />
    </Section>
  );
}

function Invitations() {
  const action = useAction();
  const [invitations, reload] = useLoaded<Invitation[]>(accountApi.invitations, action);
  const [link, setLink] = useState<string>();

  const send = async (sending: ReturnType<typeof accountApi.invite>) => {
    const invitation = await sending;
    setLink(invitation.link);
    await reload();
    if (invitation.link) return "This server sends no emails. Hand over this link:";
    if (!invitation.sent) throw new Error("The email could not be sent. Try again later.");
    return `An email to ${invitation.email} is on its way.`;
  };

  return (
    <Section title="Invite people" description="Only who is invited can join.">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={onSubmit(action, ({ email = "", name = "" }) =>
          send(accountApi.invite({ email, name })),
        )}
      >
        <LabeledInput
          label="Name"
          id="invited-name"
          name="name"
          maxLength={100}
          autoComplete="off"
        />
        <LabeledInput
          label="Email address"
          id="invited-email"
          name="email"
          type="email"
          autoComplete="off"
        />
        <Button type="submit" disabled={action.busy} className="justify-self-start">
          Invite
        </Button>
      </form>
      <Message message={action.message} />
      {link && <code className="wrap-anywhere rounded-lg bg-muted p-2 text-xs">{link}</code>}
      <ul className="grid gap-2 empty:hidden">
        {invitations?.map(({ id, name, email, expiresAt }) => (
          <li key={id} className="flex flex-wrap items-center gap-2">
            <span className="mr-auto">
              {name}, {email}
              <span className="block text-muted-foreground text-xs">
                {new Date(expiresAt) > new Date() ? `Valid until ${day(expiresAt)}` : "Expired"}
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={action.busy}
              onClick={() => action.run(() => send(accountApi.sendAgain(id)))}
            >
              Send again
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={action.busy}
              onClick={() => action.run(() => accountApi.withdraw(id).then(reload))}
            >
              Withdraw
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
