import type { FormEvent } from "react";
import { Input } from "@/components/ui/input";

export function AddTask({ onAdd }: { onAdd: (title: string) => unknown }) {
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title")).trim();
    if (title) onAdd(title);
    form.reset();
  }
  return (
    <form onSubmit={add}>
      <Input
        name="title"
        aria-label="New task"
        placeholder="Add a task"
        maxLength={500}
        autoComplete="off"
      />
    </form>
  );
}
