import { type AgentRequest, callsAgent } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { agentApi, useOwnAgent } from "./agent";
import { Badge } from "./presence";
import { rememberedActor } from "./session";
import { useSync } from "./use-sync";

export function Comments({ targetId }: { targetId: string }) {
  const client = useSync();
  const comments = client
    .list("comment")
    .filter(({ data }) => data.targetId === targetId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body")).trim();
    if (body) void client.create("comment", { targetId, body });
    form.reset();
  }

  return (
    <section className="grid gap-3 text-sm">
      <h2 className="font-medium">Comments</h2>
      {comments.map((comment) => (
        <Comment key={comment.id} comment={comment} />
      ))}
      <form onSubmit={add}>
        <Input
          name="body"
          aria-label="Comment"
          placeholder="Add a comment, or ask @claude"
          autoComplete="off"
        />
      </form>
    </section>
  );
}

function Comment({ comment }: { comment: LocalEntity<"comment"> }) {
  const { actors } = useSync();
  const author = actors.find(({ id }) => id === comment.createdBy);
  return (
    <div className="grid justify-items-start gap-1">
      {author && <Badge actor={author} />}
      <p className="whitespace-pre-wrap break-words">{comment.data.body}</p>
      <CallStatus comment={comment} />
    </div>
  );
}

const states: Record<AgentRequest["state"], string> = {
  waiting: "Claude is being called",
  called: "Claude is starting",
  working: "Claude is working on it",
  done: "",
  failed: "Claude did not answer",
};

/** How far Claude has got with a comment that calls it. */
function CallStatus({ comment }: { comment: LocalEntity<"comment"> }) {
  const ownAgent = useOwnAgent();
  const { id, request, createdBy, pending, data } = comment;
  const own = createdBy === rememberedActor()?.id;
  if (!request) {
    if (!own || pending || ownAgent || !callsAgent(data.body)) return null;
    return (
      <p className="text-muted-foreground text-xs">
        <a href="#/profile" className="underline underline-offset-4">
          Connect your Claude
        </a>{" "}
        to get an answer to comments like this.
      </p>
    );
  }
  if (request.state === "done") return null;
  return (
    <p role="status" className="text-muted-foreground text-xs">
      {[states[request.state], request.problem].filter(Boolean).join(". ")}
      {own && request.sessionUrl && request.state !== "failed" && (
        <>
          {" "}
          <a
            href={request.sessionUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Watch
          </a>
        </>
      )}
      {own && request.state === "failed" && (
        <Button variant="link" size="xs" onClick={() => void agentApi.retry(id).catch(() => {})}>
          Try again
        </Button>
      )}
    </p>
  );
}
