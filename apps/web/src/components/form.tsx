import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { type ComponentProps, type FormEvent, type ReactNode, useId } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { Action } from "@/hooks/use-action";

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

interface LabeledInputProps extends ComponentProps<"input"> {
  label: string;
  hint?: ReactNode;
}

export function LabeledInput({ label, hint, ...props }: LabeledInputProps) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} required aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  );
}

/** How an action went. */
export function Message({ message }: Pick<Action, "message">) {
  if (!message) return null;
  return (
    <Alert
      role={message.failed ? "alert" : "status"}
      variant={message.failed ? "destructive" : "default"}
    >
      {message.failed ? <TriangleAlertIcon /> : <CircleCheckIcon />}
      <AlertDescription>{message.text}</AlertDescription>
    </Alert>
  );
}

/** A button that shows that something is on its way, and cannot be pressed twice. */
export function ActionButton({
  busy,
  children,
  ...props
}: ComponentProps<typeof Button> & { busy: boolean }) {
  return (
    <Button {...props} disabled={busy || props.disabled}>
      {busy && <Spinner data-icon="inline-start" />}
      {children}
    </Button>
  );
}
