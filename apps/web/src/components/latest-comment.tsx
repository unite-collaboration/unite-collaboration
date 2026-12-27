import { displayName } from "@unite/contracts";
import { useComments } from "@/hooks/use-comments";
import { useActors } from "@/hooks/use-sync";
import { language, t } from "@/lib/i18n";
import { Ago } from "./ago";
import { Person } from "./presence";
import { WithMentions } from "./with-mentions";

interface LatestCommentProps {
  targetId: string;
  /** Shows all of them, with room for an answer. */
  onOpen: () => void;
}

/** What somebody said last, where people look first before they call a customer. Nothing once all of it is resolved. */
export function LatestComment({ targetId, onOpen }: LatestCommentProps) {
  const { threads } = useComments(targetId);
  const actors = useActors();
  const latest = threads
    .filter(({ first }) => !first.data.resolvedAt)
    .flatMap(({ first, answers }) => [first, ...answers])
    .reduce<(typeof threads)[number]["first"] | undefined>(
      (last, each) => (last && last.createdAt >= each.createdAt ? last : each),
      undefined,
    );
  if (!latest) return null;
  const author = actors.find(({ id }) => id === latest.createdBy);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="sr-only">{t("Latest comment")}: </span>
      {author && <Person actor={author} />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{author && displayName(author, actors, language)}</span>
          <Ago at={latest.createdAt} className="text-muted-foreground text-xs" />
        </span>
        <span className="wrap-anywhere line-clamp-3">
          <WithMentions text={latest.data.body} known={latest.data.mentions} isPlain />
        </span>
      </span>
    </button>
  );
}
