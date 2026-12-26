import type { LocalEntity } from "@unite/sync";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useClient } from "@/hooks/use-sync";
import { today } from "@/hooks/use-today";
import { copyTasks, daysBetween, firstDueOf, tasksToCopy } from "@/lib/copy-tasks";
import { fieldOf } from "@/lib/fields";
import { n, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import {
  Panel,
  PanelContent,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelTitle,
} from "./panel";
import { Picker } from "./picker";

/** Every project with tasks can serve as a template for another one. */
export function CopyTasks({ project, onClose }: { project: LocalEntity; onClose: () => void }) {
  const client = useClient();
  const id = useId();
  const [from, setFrom] = useState("");
  const [day, setDay] = useState<string>(today);
  const field = fieldOf("task", "projectId");
  const tasks = from ? tasksToCopy(client, from) : [];
  const first = firstDueOf(tasks);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    onClose();
    const days = first && day ? daysBetween(first, day) : undefined;
    const made = await copyTasks(client, tasks, { projectId: project.id, days });
    toast.add({
      type: "success",
      title: n(made.length, "{n} task was copied", "{n} tasks were copied"),
    });
  };
  return (
    <Panel open onOpenChange={(open) => !open && onClose()}>
      <PanelContent hasClose={false}>
        <PanelHeader>
          <PanelTitle>{t("Copy tasks from another project")}</PanelTitle>
          <PanelDescription>
            {t(
              "Into “{title}”, with subtasks, texts and people. Nothing is ticked off, and the other project stays as it is.",
              { title: titleOf(project) },
            )}
          </PanelDescription>
        </PanelHeader>
        <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col">
          <FieldGroup className="flex-1 overflow-y-auto px-6 pb-6 max-md:pt-4">
            {field && (
              <Field>
                <FieldLabel htmlFor={`${id}-from`}>{t("Project")}</FieldLabel>
                <Picker
                  id={`${id}-from`}
                  field={field}
                  value={from}
                  exceptId={project.id}
                  onChange={({ target }) => setFrom(target.value)}
                />
                {from && (
                  <FieldDescription>{n(tasks.length, "{n} task", "{n} tasks")}</FieldDescription>
                )}
              </Field>
            )}
            {first && (
              <Field>
                <FieldLabel htmlFor={`${id}-day`}>{t("The first one is due on")}</FieldLabel>
                <Input
                  id={`${id}-day`}
                  type="date"
                  value={day}
                  onChange={({ target }) => setDay(target.value)}
                />
                <FieldDescription>
                  {t("All others keep their distance. Leave it empty for tasks without a day.")}
                </FieldDescription>
              </Field>
            )}
          </FieldGroup>
          <PanelFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={!tasks.length}>
              {t("Copy tasks")}
            </Button>
          </PanelFooter>
        </form>
      </PanelContent>
    </Panel>
  );
}
