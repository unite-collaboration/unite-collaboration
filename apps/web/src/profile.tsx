import type { AgentConnection } from "@unite/contracts";
import { type FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccountSettings } from "./account-settings";
import { agentApi } from "./agent";
import { rememberedActor } from "./session";
import { SignOut } from "./sign-out";

const ROUTINE_PROMPT = `You work in unite, a shared workspace, on behalf of the person this routine belongs to.
The message that starts you only tells you that there is something to do.
1. Call get_requests of the unite connector. If it returns nothing, stop.
2. For each request, read the record it is about with get, and files with read_file.
3. Do what is asked directly in unite. Do not change anything nobody asked for.
4. Finish every request with answer_request: say briefly what you did, or what you need to know.`;

export function Profile() {
  return (
    <main className="mx-auto grid w-full max-w-2xl content-start gap-6 p-4">
      <h1 className="font-medium text-xl">{rememberedActor()?.name}</h1>
      <AccountSettings />
      <ClaudeSettings />
      <SignOut />
    </main>
  );
}

function ClaudeSettings() {
  const [connection, setConnection] = useState<AgentConnection | null>();
  const [token, setToken] = useState<string>();
  const [message, setMessage] = useState<{ text: string; failed: boolean }>();
  const [busy, setBusy] = useState(false);

  /** Runs one action at a time and shows how it went. */
  async function run(action: () => Promise<string | undefined>) {
    setBusy(true);
    setMessage(undefined);
    try {
      const text = await action();
      if (text) setMessage({ text, failed: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), failed: true });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void run(async () => {
      setConnection((await agentApi.get()).connection);
      return undefined;
    });
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const webhookToken = String(values.get("token")).trim();
    void run(async () => {
      const saved = await agentApi.connect({
        webhookUrl: String(values.get("url")).trim(),
        ...(webhookToken && { webhookToken }),
      });
      setConnection(saved);
      if (saved.token) setToken(saved.token);
      form.reset();
      return "Saved.";
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Your Claude</h2>
        </CardTitle>
        <CardDescription>
          Write @claude in a comment, or assign a task to your own Claude, and it takes over. It may
          do what you may do, and everyone sees that it was your Claude.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {connection !== undefined && (
          <form onSubmit={save} className="grid gap-4" key={connection?.webhookUrl}>
            <div className="grid gap-2">
              <Label htmlFor="url">Webhook address of your routine</Label>
              <Input
                id="url"
                name="url"
                type="url"
                required
                defaultValue={connection?.webhookUrl}
                placeholder="https://api.anthropic.com/v1/claude_code/routines/…/fire"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="webhook-token">Token of the webhook</Label>
              <Input
                id="webhook-token"
                name="token"
                type="password"
                autoComplete="off"
                required={!connection}
                placeholder={connection ? "Stored. Leave empty to keep it." : "sk-ant-oat01-…"}
              />
            </div>
            <Button type="submit" disabled={busy} className="justify-self-start">
              {connection ? "Save" : "Connect"}
            </Button>
          </form>
        )}
        {connection?.problem && !message && (
          <p role="alert" className="text-destructive">
            The last call did not work: {connection.problem}
          </p>
        )}
        {message && (
          <p
            role={message.failed ? "alert" : "status"}
            className={message.failed ? "text-destructive" : ""}
          >
            {message.text}
          </p>
        )}
        {token && <Access token={token} />}
        <Instructions />
      </CardContent>
      {connection && (
        <CardFooter className="flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { problem } = await agentApi.test();
                if (problem) throw new Error(problem);
                return "Claude was started. In a minute or two it should appear at the top.";
              })
            }
          >
            Test
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                setToken((await agentApi.renewToken()).token);
                return "The old access token no longer works.";
              })
            }
          >
            New access token
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await agentApi.disconnect();
                setConnection(null);
                setToken(undefined);
                return "Disconnected. Your Claude has no access any more.";
              })
            }
          >
            Disconnect
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

function Access({ token }: { token: string }) {
  return (
    <section className="grid gap-3 rounded-2xl bg-muted p-4" aria-label="Access for Claude">
      <p>
        Now give Claude access to unite. This token is shown only once, and whoever has it can act
        as your Claude.
      </p>
      <Copyable label="Address" value={`${location.origin}/api/mcp`} />
      <Copyable label="Header Authorization" value={`Bearer ${token}`} />
    </section>
  );
}

function Instructions() {
  return (
    <details>
      <summary className="cursor-pointer font-medium">How to set it up</summary>
      <ol className="mt-3 grid list-decimal gap-3 pl-5">
        <li>
          In Claude, create a routine with an API trigger. Copy its address and token into the
          fields above.
        </li>
        <li>
          In Claude, add a custom connector with the address and the header that appear here, and
          allow it in the routine.
        </li>
        <li>
          Use this as the prompt of the routine:
          <Copyable label="Prompt" value={ROUTINE_PROMPT} />
        </li>
        <li>Press Test. Claude then appears at the top as somebody who is here.</li>
      </ol>
    </details>
  );
}

function Copyable({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">{label}</span>
        <Button
          variant="outline"
          size="xs"
          aria-label={`Copy ${label}`}
          onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <code className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-background p-2 text-xs ring-1 ring-foreground/10">
        {value}
      </code>
    </div>
  );
}
