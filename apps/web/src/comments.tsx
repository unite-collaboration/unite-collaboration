import type { FormEvent } from "react";
import { Badge } from "./presence";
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
    <section className="grid gap-2 text-sm">
      <h3>Comments</h3>
      {comments.map(({ id, createdBy, data }) => {
        const author = client.actors.find((actor) => actor.id === createdBy);
        return (
          <div key={id} className="grid justify-items-start gap-1">
            {author && <Badge actor={author} />}
            <p className="whitespace-pre-wrap break-words">{data.body}</p>
          </div>
        );
      })}
      <form onSubmit={add}>
        <input
          name="body"
          aria-label="Comment"
          placeholder="Add a comment"
          className="field w-full"
        />
      </form>
    </section>
  );
}
