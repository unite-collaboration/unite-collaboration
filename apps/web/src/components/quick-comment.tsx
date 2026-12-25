import { useComments } from "@/hooks/use-comments";
import { t } from "@/lib/i18n";
import { MentionInput } from "./mention-input";

interface QuickCommentProps {
  targetId: string;
  /** Shows what was sent, among the others. */
  onSent: () => void;
}

/**
 * Where the comments are far below the text, a place to write one is always in sight. Otherwise, people write to
 * Claude in the text, where nobody hears them.
 */
export function QuickComment({ targetId, onSent }: QuickCommentProps) {
  const { add } = useComments(targetId);
  return (
    <div className="bg-gradient-to-t from-60% from-background to-transparent px-4 pt-4 pb-[max(0.5rem,var(--bottom))]">
      <MentionInput
        label={t("Comment")}
        placeholder={t("Comment, or @Claude")}
        onSend={(text) => {
          add(text);
          onSent();
        }}
      />
    </div>
  );
}
