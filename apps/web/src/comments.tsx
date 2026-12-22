import { type AgentRequest, callsAgent, findMentions, type Mention } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { BotIcon, UserIcon, XIcon } from "lucide-react";
import { type FormEvent, Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { agentApi, useOwnAgent } from "./agent";
import { Badge } from "./presence";
import { rememberedActor } from "./session";
import { type Place, useComments } from "./use-comments";
import { useMentions } from "./use-mentions";
import { useActors } from "./use-sync";

/** The place in the text a comment will be about, as long as it is not written. */
export type Draft = Place;

interface CommentsProps {
  targetId: string;
  draft?: Draft | undefined;
  onDraftDone?: (() => void) | undefined;
  /** Shows a place in the text. Returns false if it does not exist any more. */
  onShowPlace?: (blockId: string) => boolean;
}

export function Comments({ targetId, draft, onDraftDone, onShowPlace }: CommentsProps) {
  const { comments, add } = useComments(targetId);
  const input = useRef<HTMLInputElement>(null);
  const mentions = useMentions(input);

  useEffect(() => {
    if (!draft || !input.current) return;
    input.current.focus();
    input.current.scrollIntoView({ block: "nearest" });
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    add(String(new FormData(form).get("body")), draft);
    form.reset();
    onDraftDone?.();
  }

  return (
    <section className="grid gap-3 text-sm">
      <h2 className="font-medium">Comments</h2>
      {comments.map((comment) => (
        <Comment key={comment.id} comment={comment} onShowPlace={onShowPlace} />
      ))}
      <form onSubmit={submit} className="grid gap-2">
        {draft && (
          <div className="flex items-start gap-2">
            <Quote>{draft.quote || "An empty paragraph"}</Quote>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Comment on the whole document instead"
              onClick={onDraftDone}
            >
              <XIcon />
            </Button>
          </div>
        )}
        <div className="relative">
          <Input
            ref={input}
            onKeyDown={(event) => {
              if (mentions.onKey(event.key)) event.preventDefault();
              else if (event.key === "Escape" && draft) {
                event.currentTarget.value = "";
                onDraftDone?.();
              }
            }}
            onInput={mentions.update}
            onSelect={mentions.update}
            onBlur={mentions.close}
            name="body"
            role="combobox"
            aria-expanded={mentions.suggestions.length > 0}
            aria-controls="mentions"
            aria-label="Comment"
            placeholder="Add a comment, @ to mention somebody"
            autoComplete="off"
          />
          <Suggestions mentions={mentions} />
        </div>
      </form>
    </section>
  );
}

function Suggestions({ mentions }: { mentions: ReturnType<typeof useMentions> }) {
  if (!mentions.suggestions.length) return null;
  return (
    <div
      id="mentions"
      role="listbox"
      aria-label="People to mention"
      className="absolute bottom-full z-10 mb-1 grid min-w-48 rounded-2xl bg-popover p-1 shadow-lg ring-1 ring-foreground/10"
    >
      {mentions.suggestions.map((suggestion, index) => (
        <div
          key={suggestion.actor?.id ?? "claude"}
          role="option"
          tabIndex={-1}
          aria-selected={index === mentions.index}
          className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 aria-selected:bg-muted"
          // Before the input loses the focus.
          onMouseDown={(event) => {
            event.preventDefault();
            mentions.choose(suggestion);
          }}
        >
          {suggestion.actor ? <UserIcon className="size-4" /> : <BotIcon className="size-4" />}
          {suggestion.label}
        </div>
      ))}
    </div>
  );
}

/** The text with the names in it highlighted. */
function WithMentions({ text, known }: { text: string; known: readonly Mention[] }) {
  const found = findMentions(text, useActors(), known);
  let end = 0;
  const parts = found.map((mention) => {
    const before = text.slice(end, mention.start);
    end = mention.end;
    return (
      <Fragment key={mention.start}>
        {before}
        <strong className="font-medium">{text.slice(mention.start, mention.end)}</strong>
      </Fragment>
    );
  });
  return [...parts, text.slice(end)];
}

const Quote = ({ children }: { children: ReactNode }) => (
  <span className="line-clamp-2 min-w-0 flex-1 border-l-2 pl-2 text-left text-muted-foreground text-xs">
    {children}
  </span>
);

interface CommentProps {
  comment: LocalEntity<"comment">;
  onShowPlace: CommentsProps["onShowPlace"];
}

function Comment({ comment, onShowPlace }: CommentProps) {
  const [isLost, setIsLost] = useState(false);
  const { blockId, quote } = comment.data;
  const actors = useActors();
  const author = actors.find(({ id }) => id === comment.createdBy);
  return (
    <div className="grid justify-items-start gap-1">
      {author && <Badge actor={author} />}
      {blockId && (
        <button
          type="button"
          title="Show in the text"
          className="flex max-w-full cursor-pointer"
          onClick={() => setIsLost(onShowPlace?.(blockId) === false)}
        >
          <Quote>
            {quote}
            {isLost && " (no longer in the text)"}
          </Quote>
        </button>
      )}
      <p className="whitespace-pre-wrap break-words">
        <WithMentions text={comment.data.body} known={comment.data.mentions} />
      </p>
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
