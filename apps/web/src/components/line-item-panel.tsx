import type { LocalEntity } from "@unite/sync";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { type Field as AnyField, fieldOf } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { FieldInput } from "./field-input";
import {
  Panel,
  PanelClose,
  PanelContent,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelTitle,
} from "./panel";
import { Mark } from "./presence";

const order = [
  "title",
  "description",
  "quantity",
  "unit",
  "maxQuantity",
  "unitPrice",
  "rhythm",
  "taxRate",
];

interface LineItemPanelProps {
  item: LocalEntity;
  /** Names of fields that make no sense here, such as a rhythm on an invoice. */
  except: readonly string[];
  /** Whether it was only just added. Then somebody begins with its title. */
  isNew: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Everything about one line item. It is saved while somebody types, as everywhere else. */
export function LineItemPanel({ item, except, isNew, open, onOpenChange }: LineItemPanelProps) {
  const fields = order.flatMap((name): AnyField[] => {
    const field = except.includes(name) ? undefined : fieldOf("line_item", name);
    return field ? [field] : [];
  });
  const idOf = (name: string) => `item-${item.id}-${name}`;
  const beginWithTitle = () => {
    const input = document.getElementById(idOf("title")) as HTMLInputElement | null;
    input?.select();
    return input;
  };
  return (
    <Panel open={open} onOpenChange={onOpenChange}>
      <PanelContent
        hasClose={false}
        className="data-[side=right]:sm:max-w-md"
        {...(isNew && { initialFocus: beginWithTitle })}
      >
        <PanelHeader>
          <PanelTitle>{t("Line item")}</PanelTitle>
          <PanelDescription>{t("Saved while you type.")}</PanelDescription>
        </PanelHeader>
        <FieldGroup className="min-h-0 flex-1 gap-4 overflow-y-auto px-6 pt-1 pb-6">
          {fields.map((field) => (
            <Field key={field.name}>
              <FieldLabel htmlFor={idOf(field.name)}>{field.label}</FieldLabel>
              <div className="relative">
                <FieldInput
                  id={idOf(field.name)}
                  entity={item}
                  field={field}
                  {...(field.name === "description" && { placeholder: t("What it includes") })}
                />
                <Mark id={item.id} field={field.name} />
              </div>
            </Field>
          ))}
        </FieldGroup>
        <PanelFooter className="flex-row justify-end border-t py-4">
          <PanelClose render={<Button />}>{t("Close")}</PanelClose>
        </PanelFooter>
      </PanelContent>
    </Panel>
  );
}
