import { useComments } from "@/hooks/use-comments";
import { useAgentName } from "@/lib/agent";
import { t } from "@/lib/i18n";
import { MentionInput } from "./mention-input";

interface QuickCommentProps {
  targetId: string;
  /** Shows what was sent, among the others. */
  onSent: () => void;
}

/**
 * Where the comments are far below the text, a place to write one is always in sight. Otherwise, people write to
 * their agent in the text, where nobody hears them.
 */
export function QuickComment({ targetId, onSent }: QuickCommentProps) {
  const { add } = useComments(targetId);
  return (
    <div className="bg-linear-to-t from-70% from-background to-transparent px-4 pt-6 pb-[max(0.5rem,var(--bottom))] *:rounded-4xl *:bg-background">
      <MentionInput
        label={t("Comment")}
        placeholder={t("Comment, or @{agent}", { agent: useAgentName() })}
        onSend={(text) => {
          add(text);
          onSent();
        }}
      />
    </div>
  );
}
