import type { ComponentProps, FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Action } from "./use-action";

/** Hands over what was typed, and empties the form if that worked. */
export const onSubmit =
  ({ run }: Action, action: (values: Record<string, string>) => Promise<unknown>) =>
  (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(
      [...new FormData(form)].map(([name, value]) => [name, String(value)]),
    );
    void run(async () => {
      const text = await action(values);
      form.reset();
      return text;
    });
  };

export function LabeledInput({ label, id, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id ?? props.name}>{label}</Label>
      <Input id={id ?? props.name} required {...props} />
    </div>
  );
}

export function Message({ message }: Pick<Action, "message">) {
  if (!message) return null;
  return (
    <p
      role={message.failed ? "alert" : "status"}
      className={message.failed ? "text-destructive text-sm" : "text-sm"}
    >
      {message.text}
    </p>
  );
}
