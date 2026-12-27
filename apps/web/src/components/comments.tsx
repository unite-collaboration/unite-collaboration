import { callsAgent, displayName } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  CheckIcon,
  MessageCircleIcon,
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
import { type Draft, useComments } from "@/hooks/use-comments";
import { useRemove } from "@/hooks/use-remove";
import { useActors } from "@/hooks/use-sync";
import { useOwnAgent } from "@/lib/agent";
import { showBlock } from "@/lib/blocks";
import { language, t } from "@/lib/i18n";
import { rememberedActor } from "@/lib/session";
import { Ago } from "./ago";
import { CallStatus } from "./call-status";
import { MentionInput } from "./mention-input";
import { Nothing } from "./nothing";
import { Person } from "./presence";
import { WithMentions } from "./with-mentions";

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
    if (!draft || !input.current) return;
    if (draft.text !== undefined) input.current.value = draft.text;
    input.current.focus();
  }, [draft]);

  return (
    <section aria-label={t("Comments")} className="flex flex-col gap-4">
      {!threads.length && !draft && (
        <Nothing icon={MessageCircleIcon} title={t("No comments yet")} className="px-4 py-6">
          {t("Ask something or note what matters. With @ you bring somebody in.")}
        </Nothing>
      )}
      {open.map((thread) => (
        <Thread key={thread.first.id} {...thread} {...actions} />
      ))}
      <div className="flex flex-col gap-2">
        {draft?.blockId && (
          <div className="flex items-start gap-2">
            <Quote>{draft.quote || t("An empty paragraph")}</Quote>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t("Comment on the whole record instead")}
              onClick={onDraftDone}
            >
              <XIcon />
            </Button>
          </div>
        )}
        <MentionInput
          ref={input}
          label={t("Comment")}
          placeholder={t("Comment, or @ somebody")}
          isTall
          onSend={(text) => {
            actions.add(text, draft && { blockId: draft.blockId, quote: draft.quote });
            onDraftDone();
          }}
          onEscape={onDraftDone}
        />
      </div>
      {settled.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>
            {t("{n} resolved", { n: settled.length })}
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
            {t("Reply")}
          </Button>
        )}
        <Button variant="ghost" size="xs" onClick={() => resolve(first.id, !isResolved)}>
          {isResolved ? (
            <RotateCcwIcon data-icon="inline-start" />
          ) : (
            <CheckIcon data-icon="inline-start" />
          )}
          {isResolved ? t("Open again") : t("Resolve")}
        </Button>
      </div>
      {isAnswering && (
        <div className="pl-8">
          <MentionInput
            ref={(element) => element?.focus()}
            label={t("Reply")}
            placeholder={t("Reply")}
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
  <span className="line-clamp-2 min-w-0 flex-1 border-marker border-l-2 pl-2 text-left text-muted-foreground text-xs">
    {children}
  </span>
);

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
          <span className="font-medium">{author && displayName(author, actors, language)}</span>
          <Ago at={comment.createdAt} className="text-muted-foreground text-xs" />
          {comment.importId && (
            <span
              className="text-muted-foreground text-xs"
              title={t("Brought here by an import. The history says who did that.")}
            >
              {t("Imported")}
            </span>
          )}
          {comment.createdBy === rememberedActor()?.id && (
            <CommentMenu comment={comment} onEdit={() => setIsEditing(true)} />
          )}
        </header>
        {blockId && (
          <button
            type="button"
            title={t("Show in the text")}
            className="flex max-w-full cursor-pointer"
            onClick={() => setIsLost(!showBlock(blockId))}
          >
            <Quote>
              {quote}
              {isLost && ` (${t("no longer in the text")})`}
            </Quote>
          </button>
        )}
        {isEditing ? (
          <MentionInput
            ref={(element) => element?.focus()}
            label={t("Edit")}
            placeholder={t("Comment")}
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
            aria-label={t("Comment actions")}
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
            {t("Edit")}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => void remove(comment, t("Comment deleted"))}
          >
            <Trash2Icon />
            {t("Delete")}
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
      <a href="/settings/claude" className="underline underline-offset-4">
        {t("Connect your Claude")}
      </a>{" "}
      {t("to get an answer to comments like this.")}
    </p>
  );
}
