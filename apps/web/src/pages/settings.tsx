import type { Account, Invitation } from "@unite/contracts";
import { InfoIcon, MonitorIcon, UserIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ClaudeSettings, Copyable } from "@/components/claude-settings";
import { ActionButton, LabeledInput, Message, onSubmit } from "@/components/form";
import { Page } from "@/components/page";
import { Person } from "@/components/presence";
import { RecordFields } from "@/components/record-fields";
import { SettingsCard } from "@/components/settings-card";
import { SignOutDialog, useSignOut } from "@/components/sign-out-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WaysIn } from "@/components/ways-in";
import { useAction } from "@/hooks/use-action";
import { useLoaded } from "@/hooks/use-loaded";
import { usePush } from "@/hooks/use-push";
import { useActors, useList } from "@/hooks/use-sync";
import { accountApi } from "@/lib/account";
import { day, nameOf } from "@/lib/devices";
import { nameOfOption } from "@/lib/fields";
import { rememberedActor } from "@/lib/session";
import { setTheme, type Theme, themes, useTheme } from "@/lib/theme";

/** First what is about this person, then what is about everyone. */
const sections: { id: string; title: string; content: () => ReactNode }[] = [
  { id: "account", title: "Account", content: AccountSection },
  { id: "appearance", title: "Appearance", content: AppearanceSection },
  { id: "notifications", title: "Notifications", content: NotificationsSection },
  { id: "devices", title: "Devices", content: DevicesSection },
  { id: "claude", title: "Your Claude", content: ClaudeSettings },
  { id: "people", title: "People", content: PeopleSection },
  { id: "workspace", title: "Workspace", content: WorkspaceSection },
];

export function SettingsPage({ section }: { section?: string | undefined }) {
  const open = sections.find(({ id }) => id === section) ?? sections[0];
  if (!open) return null;
  return (
    <Page title={open.title} parents={[{ title: "Settings", href: "#/settings" }]} layout="narrow">
      <Tabs
        value={open.id}
        onValueChange={(id) => {
          location.hash = `#/settings/${id}`;
        }}
        className="gap-6"
      >
        <div className="no-scrollbar overflow-x-auto">
          <TabsList>
            {sections.map(({ id, title }) => (
              <TabsTrigger
                key={id}
                value={id}
                ref={(tab) => {
                  // On a phone, not all of them fit.
                  if (id === open.id) tab?.scrollIntoView({ block: "nearest", inline: "center" });
                }}
              >
                {title}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {sections.map(({ id, content: Content }) => (
          <TabsContent key={id} value={id} className="flex flex-col gap-6">
            <Content />
          </TabsContent>
        ))}
      </Tabs>
    </Page>
  );
}

function AccountSection() {
  const action = useAction();
  const [account, reload] = useLoaded<Account | null>(accountApi.get, action);
  const name = rememberedActor()?.name;
  return (
    <>
      <SettingsCard title="Your name" description="This is how others see you.">
        <form
          className="w-full"
          onSubmit={onSubmit(action, async ({ name = "" }) => {
            await accountApi.change({ name });
            return "Saved.";
          })}
        >
          <FieldGroup>
            <LabeledInput
              label="Name"
              name="name"
              autoComplete="name"
              maxLength={100}
              key={name}
              defaultValue={name}
            />
            <Message message={action.message} />
            <div>
              <ActionButton type="submit" busy={action.busy}>
                Save
              </ActionButton>
            </div>
          </FieldGroup>
        </form>
      </SettingsCard>
      {account === null && (
        <Alert>
          <InfoIcon />
          <AlertDescription>
            You have no email address yet, and cannot sign in anywhere else. Whoever runs this
            server can send you a link.
          </AlertDescription>
        </Alert>
      )}
      {account && <WaysIn account={account} onChange={reload} />}
    </>
  );
}

const themeNotes: Record<Theme, string> = {
  system: "Like the rest of this device",
  light: "Dark text on white",
  dark: "Easier on the eyes at night",
};

function AppearanceSection() {
  return (
    <SettingsCard title="Theme" description="Only for this device.">
      <RadioGroup
        value={useTheme()}
        onValueChange={(theme) => setTheme(theme as Theme)}
        aria-label="Theme"
        className="grid gap-3 sm:grid-cols-3"
      >
        {themes.map((theme) => (
          <FieldLabel key={theme} htmlFor={`theme-${theme}`}>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{nameOfOption(theme)}</FieldTitle>
                <FieldDescription>{themeNotes[theme]}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={theme} id={`theme-${theme}`} />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </SettingsCard>
  );
}

function NotificationsSection() {
  const push = usePush();
  const action = useAction();
  const [account, reload] = useLoaded<Account | null>(accountApi.get, action);
  return (
    <SettingsCard
      title="Notifications"
      description="What is new in your inbox appears on this device. If you do not open it within an hour, you get an email."
    >
      <FieldGroup>
        <Field orientation="horizontal" data-disabled={!push.possible || undefined}>
          <FieldContent>
            <FieldLabel htmlFor="push">On this device</FieldLabel>
            {!push.possible && (
              <FieldDescription>
                This browser cannot show notifications. On an iPhone or iPad, add unite to the home
                screen first and open it there.
              </FieldDescription>
            )}
          </FieldContent>
          <Switch
            id="push"
            checked={push.on ?? false}
            disabled={!push.possible || push.busy || push.on === undefined}
            onCheckedChange={() => void push.toggle()}
          />
        </Field>
        <Message message={push.message} />
        {account && (
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="email-alerts">By email</FieldLabel>
              <FieldDescription>About what you have not opened</FieldDescription>
            </FieldContent>
            <Switch
              id="email-alerts"
              checked={account.emailAlerts}
              disabled={action.busy}
              onCheckedChange={(emailAlerts) =>
                void action.run(() => accountApi.change({ emailAlerts }).then(reload))
              }
            />
          </Field>
        )}
        <Message message={action.message} />
      </FieldGroup>
    </SettingsCard>
  );
}

function DevicesSection() {
  const action = useAction();
  const signOut = useSignOut();
  const [sessions, reload] = useLoaded(accountApi.sessions, action);
  const others = sessions?.filter(({ current }) => !current) ?? [];
  return (
    <SettingsCard
      title="Your devices"
      description="The workspace is stored on each of them, so that it also works without a connection. Signing out a device removes its copy, as soon as it is online."
    >
      <ItemGroup>
        {sessions?.map((session) => (
          <Item key={session.id} role="listitem" variant="outline" size="sm">
            <ItemMedia variant="icon">
              <MonitorIcon />
            </ItemMedia>
            <ItemContent className="min-w-40">
              <ItemTitle>{nameOf(session)}</ItemTitle>
              <ItemDescription>
                {session.current
                  ? "This device"
                  : `${session.signedOut ? "Signed out, still has its copy. " : ""}Last used ${day(session.lastUsedAt)}`}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button
                variant="outline"
                size="sm"
                disabled={action.busy}
                onClick={() =>
                  void (session.current
                    ? signOut.ask()
                    : action.run(() => accountApi.revoke(session.id).then(reload)))
                }
              >
                {session.signedOut ? "Remove its copy" : "Sign out"}
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      {others.length > 1 && (
        <Button
          variant="outline"
          disabled={action.busy}
          onClick={() => action.run(() => accountApi.revokeOthers().then(reload))}
        >
          Sign out all other devices
        </Button>
      )}
      <Message message={action.message} />
      <SignOutDialog {...signOut} />
    </SettingsCard>
  );
}

function PeopleSection() {
  const members = useActors().filter(({ kind, disabled }) => kind === "human" && !disabled);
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
    <>
      <SettingsCard title="Invite somebody" description="Only who is invited can join.">
        <form
          className="w-full"
          onSubmit={onSubmit(action, ({ email = "", name = "" }) =>
            send(accountApi.invite({ email, name })),
          )}
        >
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <LabeledInput label="Name" name="name" maxLength={100} autoComplete="off" />
              <LabeledInput label="Email address" name="email" type="email" autoComplete="off" />
            </div>
            <Message message={action.message} />
            {link && <Copyable label="Link of the invitation" value={link} />}
            <div>
              <ActionButton type="submit" busy={action.busy}>
                Invite
              </ActionButton>
            </div>
          </FieldGroup>
        </form>
      </SettingsCard>
      {invitations && invitations.length > 0 && (
        <SettingsCard title="Invited">
          <ItemGroup>
            {invitations.map(({ id, name, email, expiresAt }) => (
              <Item key={id} role="listitem" variant="outline" size="sm">
                <ItemMedia variant="icon">
                  <UserIcon />
                </ItemMedia>
                <ItemContent className="min-w-40">
                  <ItemTitle>{name}</ItemTitle>
                  <ItemDescription>
                    {email},{" "}
                    {new Date(expiresAt) > new Date() ? `valid until ${day(expiresAt)}` : "expired"}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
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
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </SettingsCard>
      )}
      <SettingsCard title="Members">
        <ItemGroup>
          {members.map((actor) => (
            <Item key={actor.id} role="listitem" size="xs" className="px-0">
              <ItemMedia>
                <Person actor={actor} size="default" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{actor.name}</ItemTitle>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      </SettingsCard>
    </>
  );
}

function WorkspaceSection() {
  const [settings] = useList("settings");
  return (
    <SettingsCard title="Money" description="This applies to everyone, and to what is new.">
      {settings && <RecordFields entity={settings} />}
    </SettingsCard>
  );
}
