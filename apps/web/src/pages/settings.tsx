import type { Account, Language } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  AudioLinesIcon,
  BellIcon,
  BotIcon,
  CoinsIcon,
  type LucideIcon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  SunMoonIcon,
  TagIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { AgentSettings } from "@/components/agent-settings";
import { CategorySettings } from "@/components/category-settings";
import { DeleteAccount } from "@/components/delete-account";
import { Message } from "@/components/form";
import { MenuEntry, MenuList } from "@/components/menu-list";
import { Page } from "@/components/page";
import { PhotoSettings } from "@/components/photo-settings";
import { Person } from "@/components/presence";
import { RecordFields } from "@/components/record-fields";
import { RecordingSettings } from "@/components/recording-settings";
import { SettingsCard } from "@/components/settings-card";
import { SignInAccess } from "@/components/sign-in-access";
import { SignOutDialog, useSignOut } from "@/components/sign-out-dialog";
import { Badge } from "@/components/ui/badge";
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
import { useAction } from "@/hooks/use-action";
import { useLoaded } from "@/hooks/use-loaded";
import { useIsPhone } from "@/hooks/use-mobile";
import { usePush } from "@/hooks/use-push";
import { useActors, useList } from "@/hooks/use-sync";
import { accountApi } from "@/lib/account";
import { isInApp } from "@/lib/app";
import { day, nameOf } from "@/lib/devices";
import { nameOfOption } from "@/lib/fields";
import { chosenLanguage, setLanguage, t } from "@/lib/i18n";
import { braveHint, isBrave } from "@/lib/push";
import { canRecord } from "@/lib/recorder";
import { setTheme, type Theme, themes, useTheme } from "@/lib/theme";

interface SettingsSection {
  id: string;
  title: string;
  icon: LucideIcon;
  content: () => ReactNode;
}

/** What is about this person, and apart from that what is about everyone. */
const groups: { title: string; note: string; sections: SettingsSection[] }[] = [
  {
    title: t("Personal"),
    note: t("Only for you"),
    sections: [
      { id: "account", title: t("Account"), icon: UserIcon, content: AccountSection },
      {
        id: "appearance",
        title: t("Language and theme"),
        icon: SunMoonIcon,
        content: AppearanceSection,
      },
      {
        id: "notifications",
        title: t("Notifications"),
        icon: BellIcon,
        content: NotificationsSection,
      },
      { id: "devices", title: t("Devices"), icon: MonitorSmartphoneIcon, content: DevicesSection },
      ...(canRecord()
        ? [
            {
              id: "recording",
              title: t("Recording"),
              icon: AudioLinesIcon,
              content: RecordingSettings,
            },
          ]
        : []),
      { id: "agent", title: t("Your agent"), icon: BotIcon, content: AgentSettings },
    ],
  },
  {
    title: t("Workspace"),
    note: t("For everyone"),
    sections: [
      { id: "people", title: t("Members"), icon: UsersIcon, content: PeopleSection },
      {
        id: "workspace",
        title: t("Company and invoices"),
        icon: CoinsIcon,
        content: WorkspaceSection,
      },
      { id: "categories", title: t("Categories"), icon: TagIcon, content: CategorySettings },
    ],
  },
];

/** On a phone, they are on the page about oneself. */
export const settingsGroups = groups;

export function SettingsPage({ section }: { section?: string | undefined }) {
  const isPhone = useIsPhone();
  const all = groups.flatMap(({ sections }) => sections);
  const open = all.find(({ id }) => id === (section === "claude" ? "agent" : section)) ?? all[0];
  if (!open) return null;
  // On a phone, there is no room for them at the side, so they come first.
  if (isPhone && !section) return <AllSettings />;
  const Content = open.content;
  return (
    <Page
      title={open.title}
      layout="narrow"
      bar={{ title: t("Settings"), content: <Sections open={open.id} /> }}
    >
      <Content />
    </Page>
  );
}

const AllSettings = () => (
  <Page title={t("Settings")} layout="narrow">
    <nav aria-label={t("Settings")} className="flex flex-col gap-6">
      {groups.map(({ title, sections }) => (
        <MenuList key={title} title={title}>
          {sections.map(({ id, title, icon }) => (
            <MenuEntry key={id} title={title} icon={icon} href={`/settings/${id}`} />
          ))}
        </MenuList>
      ))}
    </nav>
  </Page>
);

function Sections({ open }: { open: string }) {
  return (
    <nav aria-label={t("Settings")} className="flex flex-col gap-5 px-2">
      {groups.map(({ title, note, sections }) => (
        <section key={title} aria-label={title}>
          <header className="flex items-baseline gap-2 px-3 pb-1.5 text-sm">
            <h3 className="font-medium">{title}</h3>
            <span className="text-muted-foreground text-xs">{note}</span>
          </header>
          <ul className="flex flex-col gap-0.5">
            {sections.map(({ id, title, icon: Icon }) => (
              <li key={id}>
                <a
                  href={`/settings/${id}`}
                  aria-current={id === open ? "page" : undefined}
                  className="flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=page]:bg-muted aria-[current=page]:font-medium"
                >
                  <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

function AccountSection() {
  const action = useAction();
  const [account, reload] = useLoaded<Account | null>(accountApi.get, action);
  return (
    <>
      <PhotoSettings account={account ?? null} onChange={reload} />
      {account !== undefined && <SignInAccess account={account} />}
      <Message message={action.message} />
      {account && <DeleteAccount />}
    </>
  );
}

const languages: { id: Language | ""; title: string; note?: string }[] = [
  { id: "", title: t("Automatic"), note: t("Like the rest of this device") },
  { id: "de", title: "Deutsch" },
  { id: "en", title: "English" },
];

function LanguageSettings() {
  return (
    <SettingsCard
      title={t("Language")}
      description={t("For this device, its emails and notifications.")}
    >
      <RadioGroup
        value={chosenLanguage() ?? ""}
        onValueChange={(id) => setLanguage((id || null) as Language | null)}
        aria-label={t("Language")}
        className="grid w-full gap-3 sm:grid-cols-3"
      >
        {languages.map(({ id, title, note }) => (
          <FieldLabel key={id} htmlFor={`language-${id}`}>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{title}</FieldTitle>
                {note && <FieldDescription>{note}</FieldDescription>}
              </FieldContent>
              <RadioGroupItem value={id} id={`language-${id}`} />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </SettingsCard>
  );
}

const themeNotes: Record<Theme, string> = {
  system: t("Like the rest of this device"),
  light: t("Dark text on white"),
  dark: t("Easier on the eyes at night"),
};

function AppearanceSection() {
  return (
    <>
      <LanguageSettings />
      <SettingsCard title={t("Theme")} description={t("Only for this device.")}>
        <RadioGroup
          value={useTheme()}
          onValueChange={(theme) => setTheme(theme as Theme)}
          aria-label={t("Theme")}
          className="grid w-full gap-3 sm:grid-cols-3"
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
    </>
  );
}

function NotificationsSection() {
  const push = usePush();
  const action = useAction();
  const [account, reload] = useLoaded<Account | null>(accountApi.get, action);
  return (
    <SettingsCard
      title={t("Notifications")}
      description={t("What is new appears on this device, and after an hour as an email.")}
    >
      <FieldGroup>
        <Field orientation="horizontal" data-disabled={!push.possible || undefined}>
          <FieldContent>
            <FieldLabel htmlFor="push">{t("On this device")}</FieldLabel>
            {!push.possible && (
              <FieldDescription>
                {t(
                  "This browser cannot show notifications. On an iPhone or iPad, add unite to the home screen first and open it there.",
                )}
              </FieldDescription>
            )}
            {push.on === "open" && (
              <FieldDescription>
                {isInApp()
                  ? t(
                      "As long as the app is running. On a Mac, its window can be closed. This server is not set up to wake the app up.",
                    )
                  : t(
                      "As long as unite is open on this device. This browser cannot be reached when it is closed.",
                    )}
                {isBrave() && ` ${braveHint()}`}
              </FieldDescription>
            )}
            {push.on === "blocked" && (
              <>
                <FieldDescription>
                  {t("This device does not let unite show notifications.")}
                </FieldDescription>
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={push.openSettings}
                >
                  {t("Open the settings of the device")}
                </Button>
              </>
            )}
            {isInApp() && push.on !== "blocked" && (
              <FieldDescription>
                {t("Only for this account. Each has a switch of its own.")}
              </FieldDescription>
            )}
          </FieldContent>
          <Switch
            id="push"
            checked={push.on === true || push.on === "open"}
            disabled={!push.possible || push.busy || push.on === undefined}
            onCheckedChange={() => void push.toggle()}
          />
        </Field>
        <Message message={push.message} />
        {account && (
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="email-alerts">{t("By email")}</FieldLabel>
              <FieldDescription>{t("About what you have not opened")}</FieldDescription>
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
      title={t("Your devices")}
      description={t("Each has a copy of the workspace. Signing out removes it.")}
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
                  ? t("This device")
                  : t("Last used {day}", { day: day(session.lastUsedAt) })}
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
                {t("Sign out")}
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
          {t("Sign out all other devices")}
        </Button>
      )}
      <Message message={action.message} />
      <SignOutDialog {...signOut} />
    </SettingsCard>
  );
}

function PeopleSection() {
  const action = useAction();
  const [joining] = useLoaded(accountApi.joining, action);
  const members = useActors().filter(({ kind, disabled }) => kind === "human" && !disabled);
  return (
    <>
      <SettingsCard title={t("Members")} description={t("Your company joins by signing in.")}>
        <ItemGroup>
          {members.map((actor) => (
            <Item key={actor.id} role="listitem" size="xs" className="px-0">
              <ItemMedia>
                <Person actor={actor} size="default" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{actor.name}</ItemTitle>
              </ItemContent>
              {actor.invited && (
                <Badge variant="outline" title={t("Has not signed in yet")}>
                  {t("Invited")}
                </Badge>
              )}
            </Item>
          ))}
        </ItemGroup>
      </SettingsCard>
      <SettingsCard
        title={t("Who can join")}
        description={t(
          "Whoever signs in with one of these. This is set on the server, as MEMBERS.",
        )}
      >
        {joining && (
          <ul aria-label={t("Who can join")} className="flex flex-wrap gap-2">
            {[...joining.domains.map((domain) => `@${domain}`), ...joining.addresses].map(
              (each) => (
                <li key={each}>
                  <Badge variant="secondary">{each}</Badge>
                </li>
              ),
            )}
          </ul>
        )}
        <Message message={action.message} />
      </SettingsCard>
    </>
  );
}

const companyFields =
  "companyName companyAddress companyCountry vatId taxNumber registerNumber registerCourt invoiceEmail phone website";
const invoiceFields =
  "iban bic paymentDays invoicePrefix nextInvoiceNumber invoiceFooter smallBusiness";
const lookFields = "invoiceTemplateId proposalTemplateId";
const otherFields = "currency taxRate nextProposalNumber";

function WorkspaceSection() {
  const [settings] = useList("settings");
  if (!settings) return null;
  const cards = [
    {
      title: t("Your company"),
      description: t("On every invoice. Name, address and VAT number are required."),
      names: companyFields,
    },
    {
      title: t("Invoices"),
      description: t("Bank details and numbers. With {year}, they start anew each year.", {
        year: "{year}",
      }),
      names: invoiceFields,
    },
    {
      title: t("Look of PDFs"),
      description: t(
        "Logo and colours come from the design system. Without a template, there are none.",
      ),
      names: lookFields,
    },
    {
      title: t("Finance"),
      description: t("This applies to everyone, and to what is new."),
      names: otherFields,
    },
  ];
  return cards.map(({ title, description, names }) => (
    <SettingsCard key={title} title={title} description={description}>
      <RecordFields entity={settings as LocalEntity} names={names.split(" ")} />
    </SettingsCard>
  ));
}
