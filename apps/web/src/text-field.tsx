import type { LocalEntity } from "@unite/sync";
import { useCallback, useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge, colorOf, useVisitors } from "./presence";
import { useSync } from "./use-sync";

const SAVE_DELAY_MS = 400;

interface TextFieldProps {
  entity: LocalEntity<"task" | "document" | "file">;
  field: "title" | "notes" | "name" | "description";
  value: string;
  label: string;
  multiline?: boolean;
  required?: boolean;
  placeholder?: string;
}

/**
 * Saves shortly after you stop typing. Once saved, the field shows the stored text again, so that
 * changes by others appear and are never overwritten by an old draft.
 */
export function TextField(props: TextFieldProps) {
  const { entity, field, value, label, multiline, required, placeholder } = props;
  const client = useSync();
  const id = useId();
  const visitors = useVisitors(entity.id, field);
  const [draft, setDraft] = useState<string>();
  const invalid = required && draft !== undefined && !draft.trim();

  const save = useCallback(
    async (text: string) => {
      await client.update(entity.type, entity.id, { [field]: text });
      setDraft((current) => (current === text ? undefined : current));
    },
    [client, entity.type, entity.id, field],
  );

  useEffect(() => {
    if (draft === undefined || invalid) return;
    const timer = setTimeout(() => void save(draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, invalid, save]);

  function finish() {
    if (invalid) setDraft(undefined);
    else if (draft !== undefined) void save(draft);
    client.setFocus({ entityId: entity.id, field: null, activity: "viewing" });
  }

  const [first] = visitors;
  const inputProps = {
    placeholder,
    value: draft ?? value,
    "aria-invalid": invalid,
    style: first && { outline: `2px solid ${colorOf(client.actors, first.actor.id)}` },
    onFocus: () => client.setFocus({ entityId: entity.id, field, activity: "editing" }),
    onBlur: finish,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
  };
  return (
    <div className="grid gap-1 text-sm">
      <div className="flex gap-2">
        <Label htmlFor={id}>{label}</Label>
        {visitors.map(({ sessionId, actor, editing }) => (
          <Badge key={sessionId} actor={actor} editing={editing} />
        ))}
      </div>
      {multiline ? (
        <Textarea id={id} rows={3} maxLength={100_000} {...inputProps} />
      ) : (
        <Input id={id} maxLength={field === "name" ? 300 : 500} {...inputProps} />
      )}
    </div>
  );
}
