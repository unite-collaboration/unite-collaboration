import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  KeyRoundIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FieldGroup } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { useAgentConnection } from "@/hooks/use-agent-connection";
import { t, translate } from "@/lib/i18n";
import { ActionButton, LabeledInput, Message } from "./form";
import { SettingsCard } from "./settings-card";

/** In the language somebody uses unite in, so that Claude works in it, too. */
const PROMPT = t(
  "You work in unite, a shared workspace, on behalf of the person this scheduled task belongs to.\nThe message that starts you only tells you that there is something to do.\n1. Call get_requests of the unite connector. If it returns nothing, stop.\n2. For each request, read the record it is about with get, and files with read_file.\n3. Do what is asked directly in unite. Do not change anything nobody asked for.\n4. Finish every request with answer_request: say briefly what you did, or what you need to know.",
);

/** Two connections, one for each direction. The first is enough by itself, the second needs it. */
export function ClaudeSettings() {
  const { connection, token, busy, message, ...actions } = useAgentConnection();
  return (
    <>
      <SettingsCard
        title={t("Your Claude")}
        description={t(
          "Write @claude in a comment, or assign a task to your own Claude, and it takes over. It may do what you may do, and everyone sees that it was your Claude.",
        )}
        action={connection && <Badge variant="secondary">{t("Connected")}</Badge>}
      >
        {connection === null && (
          <p className="text-sm">
            {t(
              "With MCP, your Claude can read and write in unite whenever you ask it to. That is enough to begin with. With a webhook, unite can also wake it.",
            )}
          </p>
        )}
        {connection && (
          <div className="flex flex-wrap gap-2">
            {connection.webhookUrl && (
              <Button variant="outline" disabled={busy} onClick={actions.test}>
                {t("Test")}
              </Button>
            )}
            <Button variant="destructive" disabled={busy} onClick={actions.disconnect}>
              {t("Disconnect")}
            </Button>
          </div>
        )}
        {connection?.problem && !message && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{t("The last call did not work")}</AlertTitle>
            <AlertDescription>{translate(connection.problem)}</AlertDescription>
          </Alert>
        )}
        <Message message={message} />
      </SettingsCard>
      {connection !== undefined && (
        <>
          <AccessSettings
            isConnected={connection !== null}
            token={token}
            busy={busy}
            onRenew={actions.newToken}
          />
          <WebhookSettings
            url={connection?.webhookUrl ?? undefined}
            busy={busy}
            onSave={actions.save}
          />
        </>
      )}
    </>
  );
}

interface WebhookSettingsProps {
  /** Undefined as long as there is none. */
  url: string | undefined;
  busy: boolean;
  onSave: (url: string, token: string) => unknown;
}

function WebhookSettings({ url, busy, onSave }: WebhookSettingsProps) {
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void onSave(String(values.get("url")).trim(), String(values.get("token")).trim());
  }

  return (
    <SettingsCard
      title={t("Webhook: unite wakes your Claude")}
      description={t(
        "Only needed for @claude and for tasks you assign to it. For this, Claude has a scheduled task, which used to be called a routine.",
      )}
      action={!url && <Badge variant="outline">{t("Optional")}</Badge>}
    >
      <Steps isOpen={!url}>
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
        <li>
          {t("In the advanced settings, unite has to be among the connectors. Set up MCP first.")}
        </li>
        <li>
          {t(
            "Create the task. Copy its “Fire URL” and the token into the fields below. Claude shows the token only once.",
          )}
        </li>
        <li>
          {t("Connect it and press Test at the top. Claude then appears as somebody who is here.")}
        </li>
      </Steps>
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
          <ActionButton type="submit" busy={busy} className="self-start">
            {url ? t("Save") : t("Connect")}
          </ActionButton>
        </FieldGroup>
      </form>
    </SettingsCard>
  );
}

interface AccessSettingsProps {
  isConnected: boolean;
  /** Only right after it was made. */
  token: string | undefined;
  busy: boolean;
  onRenew: () => unknown;
}

function AccessSettings({ isConnected, token, busy, onRenew }: AccessSettingsProps) {
  const address = `${location.origin}/api/mcp`;
  const bearer = `Bearer ${token ?? "…"}`;
  return (
    <SettingsCard
      title={t("MCP: your Claude works in unite")}
      description={t("With this address and an access token, Claude reads and writes in unite.")}
    >
      {!isConnected && (
        <ActionButton busy={busy} onClick={() => void onRenew()}>
          {t("Create an access token")}
        </ActionButton>
      )}
      {token && (
        <Alert>
          <KeyRoundIcon />
          <AlertTitle>{t("This is your access token")}</AlertTitle>
          <AlertDescription>
            {t("It is shown only now. Whoever has it can act as your Claude.")}
          </AlertDescription>
        </Alert>
      )}
      <div className="flex w-full flex-col gap-3">
        <Copyable label={t("Address")} value={address} />
        {token && <Copyable label={t("Header Authorization")} value={bearer} />}
      </div>
      <Steps isOpen={!isConnected || token !== undefined}>
        <li>
          {t("Open the connectors of Claude, press “Add” and then “Add custom connector”.")}{" "}
          <Outside href="https://claude.ai/customize/connectors" />
          <p className="pt-1 text-muted-foreground">
            {t("With a Team or Enterprise plan, only an owner of it can add one.")}
          </p>
        </li>
        <li>
          {t(
            "Enter the address from above. Add the request header “authorization” with the value from above, including the word Bearer.",
          )}
        </li>
        <li>
          {t(
            "Ask Claude what is new in unite. It then appears at the top as somebody who is here.",
          )}
        </li>
      </Steps>
      <div className="w-full text-sm">
        <h3 className="font-medium">{t("Also in Claude Code")}</h3>
        <p className="text-muted-foreground">
          {t("Run this once in a terminal, and unite is there in all your projects.")}{" "}
          {!token && t("Put your access token in the place of the dots.")}
        </p>
        <Copyable
          label={t("Command")}
          value={`claude mcp add --transport http --scope user unite ${address} --header "Authorization: ${bearer}"`}
          long
        />
      </div>
      {isConnected && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <Button variant="outline" disabled={busy} onClick={onRenew}>
            {t("New access token")}
          </Button>
          <p className="text-muted-foreground">
            {t("If you no longer have it. The old one then stops working everywhere.")}
          </p>
        </div>
      )}
    </SettingsCard>
  );
}

/** Out of the way for whoever has done them already. */
function Steps({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  return (
    <Collapsible key={String(isOpen)} defaultOpen={isOpen} className="w-full">
      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-3" />}>
        {t("How to set it up")}
        <ChevronDownIcon data-icon="inline-end" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="flex list-decimal flex-col gap-3 pt-3 pl-5 text-sm">{children}</ol>
      </CollapsibleContent>
    </Collapsible>
  );
}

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
