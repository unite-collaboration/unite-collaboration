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
        title="Your Claude"
        description="Write @claude in a comment, or assign a task to your own Claude, and it takes over. It may do what you may do, and everyone sees that it was your Claude."
        action={connection && <Badge variant="secondary">Connected</Badge>}
      >
        {connection !== undefined && (
          <form onSubmit={save} className="w-full" key={connection?.webhookUrl}>
            <FieldGroup>
              <LabeledInput
                label="Webhook address of your routine"
                name="url"
                type="url"
                defaultValue={connection?.webhookUrl}
                placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire"
              />
              <LabeledInput
                label="Token of the webhook"
                name="token"
                type="password"
                autoComplete="off"
                required={!connection}
                placeholder={connection ? "Stored. Leave empty to keep it." : "sk-ant-oat01-…"}
              />
              <div className="flex flex-wrap gap-2">
                <ActionButton type="submit" busy={busy}>
                  {connection ? "Save" : "Connect"}
                </ActionButton>
                {connection && (
                  <>
                    <Button variant="outline" disabled={busy} onClick={actions.test}>
                      Test
                    </Button>
                    <Button variant="outline" disabled={busy} onClick={actions.renewToken}>
                      New access token
                    </Button>
                    <Button variant="destructive" disabled={busy} onClick={actions.disconnect}>
                      Disconnect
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
            <AlertTitle>The last call did not work</AlertTitle>
            <AlertDescription>{connection.problem}</AlertDescription>
          </Alert>
        )}
        <Message message={message} />
      </SettingsCard>
      {token && (
        <SettingsCard
          title="Access for Claude"
          description="Now give Claude access to unite. This token is shown only once, and whoever has it can act as your Claude."
        >
          <Copyable label="Address" value={`${location.origin}/api/mcp`} />
          <Copyable label="Header Authorization" value={`Bearer ${token}`} />
        </SettingsCard>
      )}
      {/* Whoever has no connection yet needs this first. */}
      <Collapsible key={String(connection === null)} defaultOpen={connection === null}>
        <CollapsibleTrigger render={<Button variant="ghost" />}>
          How to set it up
          <ChevronDownIcon data-icon="inline-end" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ol className="flex list-decimal flex-col gap-3 py-3 pl-8 text-sm">
            <li>
              In Claude, create a routine with an API trigger. Copy its address and token into the
              fields above.
            </li>
            <li>
              In Claude, add a custom connector with the address and the header that appear here,
              and allow it in the routine.
            </li>
            <li>
              Use this as the prompt of the routine:
              <Copyable label="Prompt" value={ROUTINE_PROMPT} long />
            </li>
            <li>Press Test. Claude then appears at the top as somebody who is here.</li>
          </ol>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}

export function Copyable({ label, value, long }: { label: string; value: string; long?: boolean }) {
  const [copied, setCopied] = useState(false);
  const Input = long ? InputGroupTextarea : InputGroupInput;
  return (
    <div className="flex w-full flex-col gap-1.5 pt-1.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <InputGroup>
        <Input readOnly aria-label={label} value={value} className="font-mono text-xs" />
        <InputGroupAddon align={long ? "block-end" : "inline-end"}>
          <InputGroupButton
            aria-label={`Copy ${label}`}
            onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Copied" : "Copy"}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
