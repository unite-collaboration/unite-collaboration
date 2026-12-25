import type { AgentConnection, AgentGrant } from "@unite/contracts";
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

/** In the language somebody uses unite in, so that Claude works in it, too. */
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

/** Three things to do in order. When everything works, all that is left are three green checks. */
export function ClaudeSettings() {
  const { connection, wake, busy, message, ...actions } = useAgentConnection();
  const grants = connection?.grants ?? [];
  const url = connection?.webhookUrl ?? undefined;
  const canTest = grants.length > 0 && url !== undefined;
  const states: StepState[] = [
    grants.length ? "done" : "todo",
    url ? "done" : "todo",
    canTest ? wakeStates[wake] : "todo",
  ];
  const doneCount = states.filter((state) => state === "done").length;
  const current = states.findIndex((state) => state !== "done");
  const step = (index: number) => ({
    number: index + 1,
    state: states[index] ?? "todo",
    isCurrent: index === current,
  });

  return (
    <SettingsCard
      title={t("Your Claude")}
      description={t(
        "Write @claude in a comment, or assign a task to your own Claude, and it takes over. It may do what you may do, and everyone sees that it was your Claude.",
      )}
      action={
        connection !== undefined && (
          <Badge variant="secondary" className={current < 0 ? badgeTones.green : undefined}>
            {current < 0
              ? t("Everything works")
              : t("{done} of {all} done", { done: doneCount, all: states.length })}
          </Badge>
        )
      }
    >
      {connection !== undefined && (
        <ol className="w-full divide-y">
          <SetupStep
            {...step(0)}
            title={t("Let Claude into unite")}
            summary={<AccessSummary grants={grants} />}
          >
            <Access
              grants={grants}
              hasToken={connection?.hasToken ?? false}
              busy={busy}
              onRemoveGrant={actions.removeGrant}
              onRemoveToken={actions.removeToken}
            />
          </SetupStep>
          <SetupStep
            {...step(1)}
            title={t("Let unite wake Claude")}
            summary={
              url
                ? t("The scheduled task of Claude is connected")
                : t("Only needed for @claude and for tasks you assign to it")
            }
          >
            <Webhook url={url} busy={busy} onSave={actions.save} onRemove={actions.removeWebhook} />
          </SetupStep>
          <SetupStep
            {...step(2)}
            title={t("Test it")}
            summary={
              canTest ? (
                <WakeSummary wake={wake} connection={connection} />
              ) : (
                t("As soon as the first two are done")
              )
            }
          >
            <p className="text-sm">
              {t(
                "unite wakes Claude, and Claude reports back. That takes a minute or two. Nothing is changed.",
              )}
            </p>
            {wake === "silent" && canTest && (
              <p className="text-sm">
                {t(
                  "Check in the scheduled task whether unite is among its connectors, and whether the prompt is the one from step 2.",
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
          </SetupStep>
        </ol>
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

function AccessSummary({ grants }: { grants: AgentGrant[] }) {
  if (!grants.length) return t("Claude can then read and write here whenever you ask it to");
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
}: {
  wake: WakeState;
  connection: AgentConnection | null;
}) {
  if (wake === "untested") return t("Not tested yet");
  if (wake === "waiting") return t("Claude was called and is on its way …");
  if (wake === "silent") return t("Claude was called but did not come");
  if (wake === "failed") return translate(connection?.problem ?? "Claude could not be reached");
  return (
    <>
      {t("Claude came when it was called")}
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
  /** Undefined as long as there is none. */
  url: string | undefined;
  busy: boolean;
  onSave: (url: string, token: string) => unknown;
  onRemove: () => unknown;
}

function Webhook({ url, busy, onSave, onRemove }: WebhookProps) {
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void onSave(String(values.get("url")).trim(), String(values.get("token")).trim());
  }

  return (
    <>
      <Instructions>
        <li>
          {t("Open the scheduled tasks of Claude and press “New task”.")}{" "}
          <Outside href="https://claude.ai/code/routines" />
        </li>
        <li>
          {t("Use this as the prompt:")}
          <Copyable label={t("Prompt")} value={PROMPT} long />
        </li>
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
      </Instructions>
      <form onSubmit={save} className="w-full" key={url}>
        <FieldGroup>
          <LabeledInput
            label={t("Webhook address (Fire URL)")}
            name="url"
            type="url"
            defaultValue={url}
            placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire"
          />
          <LabeledInput
            label={t("Token of the webhook")}
            name="token"
            type="password"
            autoComplete="off"
            required={!url}
            placeholder={url ? t("Stored. Leave empty to keep it.") : "sk-ant-oat01-…"}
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

interface AccessProps {
  grants: AgentGrant[];
  hasToken: boolean;
  busy: boolean;
  onRemoveGrant: (id: string) => unknown;
  onRemoveToken: () => unknown;
}

function Access({ grants, hasToken, busy, onRemoveGrant, onRemoveToken }: AccessProps) {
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
              {t("From before. Whoever has it can act as your Claude.")}
            </AccessItem>
          )}
        </ItemGroup>
      )}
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
              {t(
                "Press “Connect” at unite there, and allow it here. Everybody does this themselves.",
              )}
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
    </>
  );
}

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
