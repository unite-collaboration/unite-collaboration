import {
  type AgentConnection,
  type AgentGrant,
  type AgentProvider,
  agentNameSchema,
  agentNames,
  agentProviders,
  type ConnectAgent,
} from "@unite/contracts";
import { BotIcon, CheckIcon, CopyIcon, KeyRoundIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgentConnection } from "@/hooks/use-agent-connection";
import type { WakeState } from "@/lib/agent";
import { badgeTones } from "@/lib/choices";
import { t, translate } from "@/lib/i18n";
import { Ago } from "./ago";
import { ActionButton, LabeledInput, Message } from "./form";
import { ImportHint } from "./import-hint";
import { SettingsCard } from "./settings-card";
import { SetupStep, type StepState } from "./setup-step";
import { Sideways } from "./sideways";

/** In the language somebody uses unite in, so that the agent works in it, too. */
const PROMPT = t(
  "You work in unite, a shared workspace, on behalf of the person this scheduled task belongs to.\nThe message that starts you only tells you that there is something to do.\n1. Call get_requests of the unite connector. If it returns nothing, stop.\n2. For each request, read the record it is about with get, and files with read_file.\n3. Do what is asked directly in unite. Do not change anything nobody asked for.\n4. Finish every request with answer_request: say briefly what you did, or what you need to know.",
);

const wakeStates: Record<WakeState, StepState> = {
  untested: "todo",
  waiting: "busy",
  works: "done",
  silent: "failed",
  failed: "failed",
};

/** Everything there is to do, in order. When it works, all that is left are green checks. */
export function AgentSettings() {
  const { connection, wake, busy, message, ...actions } = useAgentConnection();
  const [chosen, setChosen] = useState<AgentProvider>();
  if (connection === undefined) return <Message message={message} />;
  const provider = chosen ?? connection?.provider ?? "claude";
  const agent = agentNames[provider];
  const grants = connection?.grants ?? [];
  // Only one can be woken, so another one would take its place.
  const isThis = connection?.provider === provider;
  const url = (isThis && connection.webhookUrl) || undefined;
  /** It gets its access with every call, and cannot come by itself. */
  const isCalledOnly = provider === "gemini" || provider === "mistral";
  const canTest = (isCalledOnly || grants.length > 0) && url !== undefined;
  const steps = [
    ...(isCalledOnly
      ? []
      : [
          {
            state: grants.length ? "done" : "todo",
            title: t("Let {agent} into unite", { agent }),
            summary: <AccessSummary grants={grants} agent={agent} />,
            content: (
              <Access
                provider={provider}
                grants={grants}
                hasToken={connection?.hasToken ?? false}
                busy={busy}
                onRemoveGrant={actions.removeGrant}
                onRemoveToken={actions.removeToken}
              />
            ),
          } as const,
        ]),
    {
      state: url ? "done" : "todo",
      title: t("Let unite wake {agent}", { agent }),
      summary: url
        ? t("Connected")
        : t("Only needed to call it with @ and for tasks you assign to it"),
      content: (
        <Webhook
          key={`${provider} ${url}`}
          provider={provider}
          url={url}
          busy={busy}
          onSave={actions.save}
          onRemove={actions.removeWebhook}
        />
      ),
    } as const,
    {
      state: canTest ? wakeStates[wake] : "todo",
      title: t("Test it"),
      summary: canTest ? (
        <WakeSummary wake={wake} connection={connection} agent={agent} />
      ) : (
        t("As soon as everything above is done")
      ),
      content: (
        <>
          <p className="text-sm">
            {t(
              "unite wakes {agent}, and {agent} reports back. That takes a minute or two. Nothing is changed.",
              { agent },
            )}
          </p>
          {wake === "silent" && canTest && !isCalledOnly && (
            <p className="text-sm">
              {t(
                "Check there whether unite is connected, and whether the prompt is the one from step 2.",
              )}
            </p>
          )}
          <ActionButton
            variant={wake === "works" ? "outline" : "default"}
            busy={busy || (canTest && wake === "waiting")}
            disabled={!canTest}
            onClick={() => void actions.test()}
          >
            {wake === "untested" ? t("Test now") : t("Test again")}
          </ActionButton>
        </>
      ),
    },
  ];
  const doneCount = steps.filter(({ state }) => state === "done").length;
  const current = steps.findIndex(({ state }) => state !== "done");

  return (
    <SettingsCard
      title={t("Your agent")}
      description={t(
        "Call it with @{name} in a comment or a message, or assign it a task. It may do what you may do, and everyone sees that it was your agent.",
        { name: connection?.name ?? agent },
      )}
      action={
        <Badge variant="secondary" className={current < 0 ? badgeTones.green : undefined}>
          {current < 0
            ? t("Everything works")
            : t("{done} of {all} done", { done: doneCount, all: steps.length })}
        </Badge>
      }
    >
      <Tabs value={provider} onValueChange={setChosen} className="w-full">
        <Sideways>
          <TabsList aria-label={t("Provider")}>
            {agentProviders.map((each) => (
              <TabsTrigger key={each} value={each}>
                {agentNames[each]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Sideways>
      </Tabs>
      <ol key={provider} className="w-full divide-y">
        {steps.map(({ state, title, summary, content }, index) => (
          <SetupStep
            key={title}
            number={index + 1}
            state={state}
            isCurrent={index === current}
            title={title}
            summary={summary}
          >
            {content}
          </SetupStep>
        ))}
      </ol>
      {connection && (
        <NameForm
          key={connection.name}
          name={connection.name}
          busy={busy}
          onSave={actions.rename}
        />
      )}
      <p className="text-muted-foreground text-sm">
        <ImportHint />
      </p>
      <Message message={message} />
      {connection && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 text-muted-foreground"
          disabled={busy}
          onClick={() => void actions.disconnect()}
        >
          {t("Disconnect everything")}
        </Button>
      )}
    </SettingsCard>
  );
}

interface NameFormProps {
  name: string;
  busy: boolean;
  onSave: (name: string) => unknown;
}

/** What people write after an @. */
function NameForm({ name, busy, onSave }: NameFormProps) {
  const [written, setWritten] = useState(name);
  const isValid = agentNameSchema.safeParse({ name: written }).success;
  return (
    <form
      className="flex w-full items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(written.trim());
      }}
    >
      <div className="min-w-0 flex-1">
        <LabeledInput
          label={t("Name, in one word")}
          name="name"
          autoComplete="off"
          maxLength={30}
          value={written}
          aria-invalid={!isValid}
          onChange={({ target }) => setWritten(target.value)}
        />
      </div>
      <ActionButton
        type="submit"
        variant="outline"
        busy={busy}
        disabled={!isValid || written.trim() === name}
      >
        {t("Save")}
      </ActionButton>
    </form>
  );
}

function AccessSummary({ grants, agent }: { grants: AgentGrant[]; agent: string }) {
  if (!grants.length) {
    return t("{agent} can then read and write here whenever you ask it to", { agent });
  }
  const names = [...new Set(grants.map(({ name }) => name))].join(", ");
  const last = grants
    .flatMap(({ lastUsedAt }) => lastUsedAt ?? [])
    .sort()
    .at(-1);
  if (!last) return names;
  return (
    <>
      {names} · {t("Last active")} <Ago at={last} />
    </>
  );
}

function WakeSummary({
  wake,
  connection,
  agent,
}: {
  wake: WakeState;
  connection: AgentConnection | null;
  agent: string;
}) {
  if (wake === "untested") return t("Not tested yet");
  if (wake === "waiting") return t("{agent} was called and is on its way …", { agent });
  if (wake === "silent") return t("{agent} was called but did not come", { agent });
  if (wake === "failed") return translate(connection?.problem ?? "The agent could not be reached");
  return (
    <>
      {t("{agent} came when it was called", { agent })}
      {connection?.answeredAt && (
        <>
          {" "}
          · <Ago at={connection.answeredAt} />
        </>
      )}
    </>
  );
}

interface WebhookProps {
  provider: AgentProvider;
  /** Undefined as long as there is none. */
  url: string | undefined;
  busy: boolean;
  onSave: (input: ConnectAgent) => unknown;
  onRemove: () => unknown;
}

function Webhook({ provider, url, busy, onSave, onRemove }: WebhookProps) {
  const { Steps, address, token } = webhooks[provider];
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const webhookToken = String(values.get("token")).trim();
    void onSave({
      provider,
      ...(address && { webhookUrl: String(values.get("url")).trim() }),
      ...(webhookToken && { webhookToken }),
    });
  }

  return (
    <>
      <Instructions>
        <Steps />
      </Instructions>
      <form onSubmit={save} className="w-full">
        <FieldGroup>
          {address && (
            <LabeledInput
              label={address.label}
              name="url"
              type="url"
              defaultValue={url}
              placeholder={address.example}
            />
          )}
          <LabeledInput
            label={token.label}
            name="token"
            type="password"
            autoComplete="off"
            required={!url}
            placeholder={url ? t("Stored. Leave empty to keep it.") : token.example}
          />
          <div className="flex flex-wrap gap-2">
            <ActionButton type="submit" busy={busy}>
              {url ? t("Save") : t("Connect")}
            </ActionButton>
            {url && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void onRemove()}
              >
                {t("Disconnect")}
              </Button>
            )}
          </div>
        </FieldGroup>
      </form>
    </>
  );
}

const PromptStep = () => (
  <li>
    {t("Use this as the prompt:")}
    <Copyable label={t("Prompt")} value={PROMPT} long />
  </li>
);

const ClaudeSteps = () => (
  <>
    <li>
      {t("Open the scheduled tasks of Claude and press “New task”.")}{" "}
      <Outside href="https://claude.ai/code/routines" />
    </li>
    <PromptStep />
    <li>
      {t(
        "As the trigger, choose “API”. If Claude asks for a repository, choose any: it is not used.",
      )}
    </li>
    <li>{t("In the advanced settings, unite has to be among the connectors.")}</li>
    <li>
      {t(
        "Create the task. Copy its “Fire URL” and the token into the fields below. Claude shows the token only once.",
      )}
    </li>
  </>
);

const ChatGptSteps = () => (
  <>
    <li>
      {t("Make a workspace agent in ChatGPT, with unite among its apps.")}{" "}
      <Outside href="https://developers.openai.com/workspace-agents/trigger-runs" />
      <p className="pt-1 text-muted-foreground">
        {t("This needs a ChatGPT workspace where an administrator allows it.")}
      </p>
    </li>
    <PromptStep />
    <li>{t("Add an API trigger. Copy its address and an access token into the fields below.")}</li>
  </>
);

/** Whoever is called with a key gets everything it needs along with the call. */
function KeySteps({ href }: { href: string }) {
  return (
    <>
      <li>
        {t("Create an API key and copy it into the field below.")} <Outside href={href} />
        <p className="pt-1 text-muted-foreground">
          {t("Each call is billed to this key, apart from any subscription.")}
        </p>
      </li>
      <li>
        {t(
          "With each call, unite lets it in for two hours. It can then read and change whatever you can, your private conversations included.",
        )}
      </li>
    </>
  );
}

interface WebhookForm {
  Steps: () => ReactNode;
  address?: { label: string; example: string };
  token: { label: string; example: string };
}

const webhooks: Record<AgentProvider, WebhookForm> = {
  claude: {
    Steps: ClaudeSteps,
    address: {
      label: t("Webhook address (Fire URL)"),
      example: "https://api.anthropic.com/v1/claude_code/routines/…/fire",
    },
    token: { label: t("Token of the webhook"), example: "sk-ant-oat01-…" },
  },
  chatgpt: {
    Steps: ChatGptSteps,
    address: {
      label: t("Address of the trigger"),
      example: "https://api.chatgpt.com/v1/workspace_agents/…/trigger",
    },
    token: { label: t("Access token"), example: "" },
  },
  gemini: {
    Steps: () => <KeySteps href="https://aistudio.google.com/api-keys" />,
    token: { label: t("API key"), example: "" },
  },
  mistral: {
    Steps: () => <KeySteps href="https://console.mistral.ai/api-keys" />,
    token: { label: t("API key"), example: "" },
  },
};

interface AccessProps {
  provider: AgentProvider;
  grants: AgentGrant[];
  hasToken: boolean;
  busy: boolean;
  onRemoveGrant: (id: string) => unknown;
  onRemoveToken: () => unknown;
}

function Access({ provider, grants, hasToken, busy, onRemoveGrant, onRemoveToken }: AccessProps) {
  const address = `${location.origin}/api/mcp`;
  return (
    <>
      {(grants.length > 0 || hasToken) && (
        <ItemGroup>
          {grants.map(({ id, name, createdAt, lastUsedAt }) => (
            <AccessItem
              key={id}
              icon={<BotIcon />}
              name={name}
              busy={busy}
              onRemove={() => onRemoveGrant(id)}
            >
              {lastUsedAt ? t("Last active") : t("Allowed")} <Ago at={lastUsedAt ?? createdAt} />
            </AccessItem>
          ))}
          {hasToken && (
            <AccessItem
              icon={<KeyRoundIcon />}
              name={t("Access token")}
              busy={busy}
              onRemove={onRemoveToken}
            >
              {t("From before. Whoever has it can act as your agent.")}
            </AccessItem>
          )}
        </ItemGroup>
      )}
      {provider === "chatgpt" ? (
        <ChatGptAccess address={address} />
      ) : (
        <ClaudeAccess address={address} />
      )}
    </>
  );
}

const ChatGptAccess = ({ address }: { address: string }) => (
  <Instructions>
    <li>
      {t("Add an app of your own in the settings of ChatGPT.")}{" "}
      <Outside href="https://chatgpt.com/#settings/Connectors" />
    </li>
    <li>
      {t("Enter this address, and choose OAuth.")}
      <Copyable label={t("Address")} value={address} />
    </li>
    <li>
      {t("Press “Connect” at unite there, and allow it here. Everybody does this themselves.")}
    </li>
  </Instructions>
);

const ClaudeAccess = ({ address }: { address: string }) => (
  <Tabs defaultValue="claude" className="w-full gap-4">
    <TabsList>
      <TabsTrigger value="claude">Claude</TabsTrigger>
      <TabsTrigger value="code">Claude Code</TabsTrigger>
    </TabsList>
    <TabsContent value="claude">
      <Instructions>
        <li>
          {t("Open the connectors of Claude, press “Add” and then “Add custom connector”.")}{" "}
          <Outside href="https://claude.ai/customize/connectors" />
          <p className="pt-1 text-muted-foreground">
            {t(
              "With a Team or Enterprise plan, an owner of it does this once for everybody, in the settings of the organization.",
            )}
          </p>
        </li>
        <li>
          {t("Enter this address. Leave everything else empty.")}
          <Copyable label={t("Address")} value={address} />
        </li>
        <li>
          {t("Press “Connect” at unite there, and allow it here. Everybody does this themselves.")}
        </li>
      </Instructions>
    </TabsContent>
    <TabsContent value="code">
      <Instructions>
        <li>
          {t("Run this once in a terminal:")}
          <Copyable
            label={t("Command")}
            value={`claude mcp add --transport http --scope user unite ${address}`}
            long
          />
        </li>
        <li>{t("Enter /mcp in Claude Code, choose unite and sign in.")}</li>
      </Instructions>
    </TabsContent>
  </Tabs>
);

interface AccessItemProps {
  icon: ReactNode;
  name: string;
  busy: boolean;
  onRemove: () => unknown;
  children: ReactNode;
}

const AccessItem = ({ icon, name, busy, onRemove, children }: AccessItemProps) => (
  <Item role="listitem" variant="outline" size="sm">
    <ItemMedia variant="icon">{icon}</ItemMedia>
    <ItemContent className="min-w-40">
      <ItemTitle>{name}</ItemTitle>
      <ItemDescription>{children}</ItemDescription>
    </ItemContent>
    <ItemActions>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void onRemove()}>
        {t("Disconnect")}
      </Button>
    </ItemActions>
  </Item>
);

const Instructions = ({ children }: { children: ReactNode }) => (
  <ol className="flex w-full list-decimal flex-col gap-3 pl-5 text-sm">{children}</ol>
);

const Outside = ({ href }: { href: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
    {href.replace("https://", "")}
  </a>
);

function Copyable({ label, value, long }: { label: string; value: string; long?: boolean }) {
  const [copied, setCopied] = useState(false);
  const Input = long ? InputGroupTextarea : InputGroupInput;
  return (
    <div className="flex w-full flex-col gap-1.5 pt-1.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <InputGroup>
        <Input readOnly aria-label={label} value={value} className="font-mono text-xs" />
        <InputGroupAddon align={long ? "block-end" : "inline-end"}>
          <InputGroupButton
            aria-label={t("Copy {name}", { name: label })}
            onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? t("Copied") : t("Copy")}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
