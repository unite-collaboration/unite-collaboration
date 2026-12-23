import { CheckIcon, ChevronDownIcon, CopyIcon, TriangleAlertIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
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
import { t } from "@/lib/i18n";
import { ActionButton, LabeledInput, Message } from "./form";
import { SettingsCard } from "./settings-card";

const ROUTINE_PROMPT = `You work in unite, a shared workspace, on behalf of the person this routine belongs to.
The message that starts you only tells you that there is something to do.
1. Call get_requests of the unite connector. If it returns nothing, stop.
2. For each request, read the record it is about with get, and files with read_file.
3. Do what is asked directly in unite. Do not change anything nobody asked for.
4. Finish every request with answer_request: say briefly what you did, or what you need to know.`;

export function ClaudeSettings() {
  const { connection, token, busy, message, ...actions } = useAgentConnection();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void actions.save(String(values.get("url")).trim(), String(values.get("token")).trim());
  }

  return (
    <>
      <SettingsCard
        title={t("Your Claude")}
        description={t(
          "Write @claude in a comment, or assign a task to your own Claude, and it takes over. It may do what you may do, and everyone sees that it was your Claude.",
        )}
        action={connection && <Badge variant="secondary">{t("Connected")}</Badge>}
      >
        {connection !== undefined && (
          <form onSubmit={save} className="w-full" key={connection?.webhookUrl}>
            <FieldGroup>
              <LabeledInput
                label={t("Webhook address of your routine")}
                name="url"
                type="url"
                defaultValue={connection?.webhookUrl}
                placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire"
              />
              <LabeledInput
                label={t("Token of the webhook")}
                name="token"
                type="password"
                autoComplete="off"
                required={!connection}
                placeholder={connection ? t("Stored. Leave empty to keep it.") : "sk-ant-oat01-…"}
              />
              <div className="flex flex-wrap gap-2">
                <ActionButton type="submit" busy={busy}>
                  {connection ? t("Save") : t("Connect")}
                </ActionButton>
                {connection && (
                  <>
                    <Button variant="outline" disabled={busy} onClick={actions.test}>
                      {t("Test")}
                    </Button>
                    <Button variant="outline" disabled={busy} onClick={actions.renewToken}>
                      {t("New access token")}
                    </Button>
                    <Button variant="destructive" disabled={busy} onClick={actions.disconnect}>
                      {t("Disconnect")}
                    </Button>
                  </>
                )}
              </div>
            </FieldGroup>
          </form>
        )}
        {connection?.problem && !message && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{t("The last call did not work")}</AlertTitle>
            <AlertDescription>{connection.problem}</AlertDescription>
          </Alert>
        )}
        <Message message={message} />
      </SettingsCard>
      {token && (
        <SettingsCard
          title={t("Access for Claude")}
          description={t(
            "Now give Claude access to unite. This token is shown only once, and whoever has it can act as your Claude.",
          )}
        >
          <Copyable label={t("Address")} value={`${location.origin}/api/mcp`} />
          <Copyable label={t("Header Authorization")} value={`Bearer ${token}`} />
        </SettingsCard>
      )}
      {/* Whoever has no connection yet needs this first. */}
      <Collapsible key={String(connection === null)} defaultOpen={connection === null}>
        <CollapsibleTrigger render={<Button variant="ghost" />}>
          {t("How to set it up")}
          <ChevronDownIcon data-icon="inline-end" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ol className="flex list-decimal flex-col gap-3 py-3 pl-8 text-sm">
            <li>
              {t(
                "In Claude, create a routine with an API trigger. Copy its address and token into the fields above.",
              )}
            </li>
            <li>
              {t(
                "In Claude, add a custom connector with the address and the header that appear here, and allow it in the routine.",
              )}
            </li>
            <li>
              {t("Use this as the prompt of the routine:")}
              <Copyable label={t("Prompt")} value={ROUTINE_PROMPT} long />
            </li>
            <li>{t("Press Test. Claude then appears at the top as somebody who is here.")}</li>
          </ol>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}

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
