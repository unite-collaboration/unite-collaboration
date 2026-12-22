import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, useVisitors } from "./presence";
import { useSync } from "./use-sync";

export function DocumentList() {
  const client = useSync();
  const documents = client.list("document").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title")).trim();
    if (title) location.hash = `#/documents/${await client.create("document", { title })}`;
  }

  return (
    <main className="mx-auto grid w-full max-w-3xl content-start gap-4 p-4">
      <form onSubmit={create} className="flex gap-2">
        <Input
          name="title"
          aria-label="Title of the new document"
          placeholder="New document"
          maxLength={500}
        />
        <Button type="submit">Create</Button>
      </form>
      {documents.length === 0 && <p className="text-muted-foreground text-sm">No documents yet.</p>}
      <ul className="divide-y divide-border">
        {documents.map(({ id, updatedAt, data }) => (
          <li key={id}>
            <a href={`#/documents/${id}`} className="flex flex-wrap items-center gap-2 py-3">
              <span className="font-medium">{data.title}</span>
              <Visitors id={id} />
              <time className="ml-auto text-muted-foreground text-sm" dateTime={updatedAt}>
                {new Date(updatedAt).toLocaleString()}
              </time>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function Visitors({ id }: { id: string }) {
  return useVisitors(id).map(({ sessionId, actor, editing }) => (
    <Badge key={sessionId} actor={actor} editing={editing} />
  ));
}
