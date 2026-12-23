import { callsAgent, displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  CheckIcon,
  MoreHorizontalIcon,
  PencilIcon,
  ReplyIcon,
  RotateCcwIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { type Place, useComments } from "@/hooks/use-comments";
import { useRemove } from "@/hooks/use-remove";
import { useActors } from "@/hooks/use-sync";
import { useOwnAgent } from "@/lib/agent";
import { showBlock } from "@/lib/blocks";
import { rememberedActor } from "@/lib/session";
import { CallStatus } from "./call-status";
import { MentionInput } from "./mention-input";
import { Person } from "./presence";
import { WithMentions } from "./with-mentions";

/** The place in the text a comment will be about, as long as it is not written. */
export type Draft = Place;

interface CommentsProps {
  targetId: string;
  draft: Draft | undefined;
  onDraftDone: () => void;
}

type Actions = Pick<ReturnType<typeof useComments>, "add" | "edit" | "resolve">;

export function Comments({ targetId, draft, onDraftDone }: CommentsProps) {
  const { threads, ...actions } = useComments(targetId);
  const input = useRef<HTMLTextAreaElement>(null);
  const open = threads.filter(({ first }) => !first.data.resolvedAt);
  const settled = threads.filter(({ first }) => first.data.resolvedAt);

  useEffect(() => {
    if (draft) input.current?.focus();
  }, [draft]);

  return (
    <section aria-label="Comments" className="flex flex-col gap-4">
      {open.map((thread) => (
        <Thread key={thread.first.id} {...thread} {...actions} />
      ))}
      <div className="flex flex-col gap-2">
        {draft && (
          <div className="flex items-start gap-2">
            <Quote>{draft.quote || "An empty paragraph"}</Quote>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Comment on the whole record instead"
              onClick={onDraftDone}
            >
              <XIcon />
            </Button>
          </div>
        )}
        <MentionInput
          ref={input}
          label="Comment"
          placeholder="Comment, or @ somebody"
          onSend={(text) => {
            actions.add(text, draft);
            onDraftDone();
          }}
          onEscape={onDraftDone}
        />
      </div>
      {settled.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>
            {settled.length} resolved
          </CollapsibleTrigger>
          <CollapsibleContent className="flex flex-col gap-4 pt-4">
            {settled.map((thread) => (
              <Thread key={thread.first.id} {...thread} {...actions} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </section>
  );
}

interface ThreadProps extends Actions {
  first: LocalEntity<"comment">;
  answers: LocalEntity<"comment">[];
}

function Thread({ first, answers, add, edit, resolve }: ThreadProps) {
  const [isAnswering, setIsAnswering] = useState(false);
  const isResolved = first.data.resolvedAt !== null;
  return (
    <div className="flex flex-col gap-3">
      <Comment comment={first} onEdit={edit} />
      {answers.length > 0 && (
        <div className="flex flex-col gap-3 pl-8">
          {answers.map((answer) => (
            <Comment key={answer.id} comment={answer} onEdit={edit} />
          ))}
        </div>
      )}
      <div className="flex gap-1 pl-7">
        {!isResolved && (
          <Button variant="ghost" size="xs" onClick={() => setIsAnswering(true)}>
            <ReplyIcon data-icon="inline-start" />
            Reply
          </Button>
        )}
        <Button variant="ghost" size="xs" onClick={() => resolve(first.id, !isResolved)}>
          {isResolved ? (
            <RotateCcwIcon data-icon="inline-start" />
          ) : (
            <CheckIcon data-icon="inline-start" />
          )}
          {isResolved ? "Open again" : "Resolve"}
        </Button>
      </div>
      {isAnswering && (
        <div className="pl-8">
          <MentionInput
            ref={(element) => element?.focus()}
            label={`Answer ${first.id}`}
            placeholder="Reply"
            onSend={(text) => {
              add(text, { parentId: first.id });
              setIsAnswering(false);
            }}
            onEscape={() => setIsAnswering(false)}
          />
        </div>
      )}
      <Separator />
    </div>
  );
}

const Quote = ({ children }: { children: ReactNode }) => (
  <span className="line-clamp-2 min-w-0 flex-1 border-l-2 pl-2 text-left text-muted-foreground text-xs">
    {children}
  </span>
);

const timeOf = (at: string) =>
  new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

interface CommentProps {
  comment: LocalEntity<"comment">;
  onEdit: Actions["edit"];
}

function Comment({ comment, onEdit }: CommentProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isLost, setIsLost] = useState(false);
  const { blockId, quote, body, mentions } = comment.data;
  const actors = useActors();
  const author = actors.find(({ id }) => id === comment.createdBy);
  return (
    <article className="flex gap-2">
      {author && <Person actor={author} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <header className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{author && displayName(author, actors)}</span>
          <time className="text-muted-foreground text-xs" dateTime={comment.createdAt}>
            {timeOf(comment.createdAt)}
          </time>
          {comment.createdBy === rememberedActor()?.id && (
            <CommentMenu comment={comment} onEdit={() => setIsEditing(true)} />
          )}
        </header>
        {blockId && (
          <button
            type="button"
            title="Show in the text"
            className="flex max-w-full cursor-pointer"
            onClick={() => setIsLost(!showBlock(blockId))}
          >
            <Quote>
              {quote}
              {isLost && " (no longer in the text)"}
            </Quote>
          </button>
        )}
        {isEditing ? (
          <MentionInput
            ref={(element) => element?.focus()}
            label={`Change ${comment.id}`}
            placeholder="Comment"
            defaultValue={body}
            onSend={(text) => {
              onEdit(comment.id, text);
              setIsEditing(false);
            }}
            onEscape={() => setIsEditing(false)}
          />
        ) : (
          <p className="wrap-anywhere whitespace-pre-wrap">
            <WithMentions text={body} known={mentions} />
          </p>
        )}
        <CommentCall comment={comment} />
      </div>
    </article>
  );
}

/** Only for whoever wrote it. */
function CommentMenu({
  comment,
  onEdit,
}: {
  comment: CommentProps["comment"];
  onEdit: () => void;
}) {
  const remove = useRemove();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Comment actions"
            className="ml-auto text-muted-foreground"
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onEdit}>
            <PencilIcon />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => void remove(comment, "Comment deleted")}
          >
            <Trash2Icon />
            Delete
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** How far Claude has got with a comment that calls it. */
function CommentCall({ comment }: { comment: LocalEntity<"comment"> }) {
  const ownAgent = useOwnAgent();
  const { id, request, createdBy, pending, data } = comment;
  const own = createdBy === rememberedActor()?.id;
  if (request) return <CallStatus id={id} request={request} own={own} />;
  if (!own || pending || ownAgent || !callsAgent(data.body)) return null;
  return (
    <p className="text-muted-foreground text-xs">
      <a href="#/settings/claude" className="underline underline-offset-4">
        Connect your Claude
      </a>{" "}
      to get an answer to comments like this.
    </p>
  );
}
