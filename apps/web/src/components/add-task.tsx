import { PlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";

interface AddTaskProps {
  onAdd: (title: string) => unknown;
  /** Where the task goes, for those who cannot see it. */
  label?: string;
  /** Also for everybody else, where the page does not say it. */
  isLabelShown?: boolean;
}

/** For writing down one task after the other without leaving the page. */
export function AddTask({ onAdd, label = t("Add task"), isLabelShown }: AddTaskProps) {
  const [isOpen, setIsOpen] = useState(false);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title")).trim();
    if (title) onAdd(title);
    form.reset();
  }

  if (!isOpen) {
    return (
      <Button
        variant="ghost"
        size="sm"
        aria-label={label}
        className="justify-start self-start text-muted-foreground"
        onClick={() => setIsOpen(true)}
      >
        <PlusIcon data-icon="inline-start" />
        {isLabelShown ? label : t("Add task")}
      </Button>
    );
  }
  return (
    <form onSubmit={add}>
      <Input
        ref={(element) => element?.focus()}
        name="title"
        aria-label={label}
        placeholder={t("What is there to do?")}
        maxLength={500}
        autoComplete="off"
        onKeyDown={({ key }) => key === "Escape" && setIsOpen(false)}
        onBlur={(event) => {
          // What was typed counts, also without Enter.
          event.currentTarget.form?.requestSubmit();
          setIsOpen(false);
        }}
      />
    </form>
  );
}
