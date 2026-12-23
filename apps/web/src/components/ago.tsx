import { useAgo } from "@/hooks/use-ago";

/** How long ago something was. Whoever points at it sees exactly when. */
export const Ago = ({ at, className }: { at: string; className?: string }) => (
  <time
    dateTime={at}
    title={new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
    className={className}
  >
    {useAgo(at)}
  </time>
);
