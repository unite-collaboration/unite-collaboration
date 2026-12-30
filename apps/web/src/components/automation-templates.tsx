import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { type Template, templates } from "@/lib/automation-templates";
import { t } from "@/lib/i18n";
import { places } from "@/lib/navigation";
import { CreateButton, CreateDialog } from "./create-record";
import { Nothing } from "./nothing";
import { Sideways } from "./sideways";

/** As long as there is none: what people mostly want, ready to use. */
export function FirstAutomation() {
  const [chosen, setChosen] = useState<Template>();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Nothing
        icon={places.automations.icon}
        title={t("Let Claude do it every time")}
        className="pb-0"
        action={<CreateButton type="automation" />}
      >
        {t(
          "Write down once what is to be done. Claude does it with a click, at a fixed time, or as soon as something is new or done.",
        )}
      </Nothing>
      <ul aria-label={t("To begin with")} className="grid gap-3 sm:grid-cols-2">
        {templates.map((template) => (
          <li key={template.id}>
            <Item
              variant="outline"
              className="lifts h-full cursor-pointer items-start text-left"
              render={<button type="button" onClick={() => setChosen(template)} />}
            >
              <ItemMedia variant="icon">
                <template.icon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{template.data.title}</ItemTitle>
                <ItemDescription className="line-clamp-none">{template.about}</ItemDescription>
              </ItemContent>
            </Item>
          </li>
        ))}
      </ul>
      {chosen && (
        <CreateDialog
          key={chosen.id}
          type="automation"
          template={chosen}
          open
          onOpenChange={(open) => !open && setChosen(undefined)}
        />
      )}
    </div>
  );
}

/** Above an empty form. Whoever has begun to write needs none. */
export function TemplateButtons({ onChoose }: { onChoose: (template: Template) => void }) {
  return (
    <Sideways>
      <ul aria-label={t("To begin with")} className="flex w-max gap-1.5 px-6">
        {templates.map((template) => (
          <li key={template.id}>
            <Button type="button" variant="outline" size="xs" onClick={() => onChoose(template)}>
              <template.icon data-icon="inline-start" />
              {template.data.title}
            </Button>
          </li>
        ))}
      </ul>
    </Sideways>
  );
}
