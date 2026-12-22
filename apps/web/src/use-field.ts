import type { EntityDataByType, EntityType } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Field, fromInput, toInput } from "./fields";
import { useClient } from "./use-sync";

/** While somebody types, others see it this often. */
const SAVE_MS = 400;

/**
 * Edits one field of an entity live: others see where somebody is typing, and what, while they do it.
 * Use it for any input anywhere, in a form as well as in a table.
 *
 * Once saved, the field shows the stored value again, so that changes by others appear and are never
 * overwritten by an old draft.
 */
export function useField(entity: LocalEntity, field: Field) {
  const client = useClient();
  const { id, type } = entity;
  const { name } = field;
  const values = entity.data as unknown as Record<string, unknown>;
  const stored = toInput(field, values[name]);
  const [draft, setDraft] = useState<string>();
  const unsaved = useRef<string>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isValid = draft === undefined || fromInput(field, draft) !== undefined;

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const text = unsaved.current;
    unsaved.current = undefined;
    if (text === undefined) return;
    const value = fromInput(field, text);
    if (value === undefined) return;
    await client.update(type, id, { [name]: value } as Partial<EntityDataByType[EntityType]>);
    // Not while "1.5" is on its way to "1.55": the stored value looks different.
    setDraft((current) => (current === toInput(field, value) ? undefined : current));
  }, [client, type, id, name, field]);

  // What was typed last must not get lost when the page changes.
  useEffect(() => () => void save(), [save]);

  const focus = (activity: "editing" | "viewing") =>
    client.setFocus({ entityId: id, field: activity === "editing" ? name : null, activity });

  return {
    value: draft ?? stored,
    isValid,
    onFocus: () => focus("editing"),
    onBlur: () => {
      void save().then(() => setDraft(undefined));
      focus("viewing");
    },
    onChange: (event: { target: { value: string } }) => {
      setDraft(event.target.value);
      unsaved.current = event.target.value;
      timer.current ??= setTimeout(() => void save(), SAVE_MS);
      focus("editing");
    },
  };
}
