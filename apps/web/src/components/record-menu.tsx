import type { LocalEntity } from "@unite/sync";
import { MoreHorizontalIcon } from "lucide-react";
import {
  type ComponentType,
  Fragment,
  type MouseEvent,
  type ReactNode,
  type TouchEvent,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type NewRecord, type RecordAction, useRecordActions } from "@/hooks/use-record-actions";
import { useClient } from "@/hooks/use-sync";
import { feelPress } from "@/lib/app";
import type { Invoice } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { CancelInvoice } from "./cancel-invoice";
import { ChoiceIcon } from "./choice";
import { CopyTasks } from "./copy-tasks";
import { CreateDialog } from "./create-record";
import { HistoryDrawer } from "./history-drawer";
import { Person } from "./presence";
import { ValueDialog, type ValueToChoose } from "./value-dialog";

type Part = ComponentType<{
  children?: ReactNode;
  className?: string;
  value?: string;
  variant?: "default" | "destructive";
  onClick?: () => void;
  onValueChange?: (value: string) => void;
}>;

interface Kit {
  Group: Part;
  Item: Part;
  RadioGroup: Part;
  RadioItem: Part;
  Separator: Part;
  Sub: Part;
  SubContent: Part;
  SubTrigger: Part;
}

const contextKit = {
  Group: ContextMenuGroup,
  Item: ContextMenuItem,
  RadioGroup: ContextMenuRadioGroup,
  RadioItem: ContextMenuRadioItem,
  Separator: ContextMenuSeparator,
  Sub: ContextMenuSub,
  SubContent: ContextMenuSubContent,
  SubTrigger: ContextMenuSubTrigger,
} as unknown as Kit;

const dropdownKit = {
  Group: DropdownMenuGroup,
  Item: DropdownMenuItem,
  RadioGroup: DropdownMenuRadioGroup,
  RadioItem: DropdownMenuRadioItem,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubContent: DropdownMenuSubContent,
  SubTrigger: DropdownMenuSubTrigger,
} as unknown as Kit;

/** The same entries, whichever way the menu is opened. */
function Actions({ groups, kit }: { groups: RecordAction[][]; kit: Kit }) {
  const { Group, Item, Separator } = kit;
  return groups
    .filter((group) => group.length > 0)
    .map((group, index) => (
      <Fragment key={group[0]?.id}>
        {index > 0 && <Separator />}
        <Group>
          {group.map((action) =>
            action.choose ? (
              <Choices key={action.id} action={action} kit={kit} />
            ) : (
              <Item
                key={action.id}
                variant={action.isDestructive ? "destructive" : "default"}
                onClick={() => void action.run?.()}
              >
                <action.icon />
                {action.label}
              </Item>
            ),
          )}
        </Group>
      </Fragment>
    ));
}

function Choices({ action, kit }: { action: RecordAction; kit: Kit }) {
  const { Item, RadioGroup, RadioItem, Separator, Sub, SubContent, SubTrigger } = kit;
  const { choose, icon: Icon, label } = action;
  if (!choose) return null;
  return (
    <Sub>
      <SubTrigger className="gap-2.5">
        <Icon />
        {label}
      </SubTrigger>
      <SubContent>
        <RadioGroup value={choose.current} onValueChange={(value) => void choose.run(value)}>
          {choose.options.map(({ id, label, option, actor }) => (
            <RadioItem key={id} value={id}>
              {option && <ChoiceIcon field={choose.field.name} option={option} />}
              {actor && <Person actor={actor} />}
              {label}
            </RadioItem>
          ))}
        </RadioGroup>
        {choose.more && (
          <>
            <Separator />
            <Item onClick={() => void choose.more?.run()}>{choose.more.label}</Item>
          </>
        )}
      </SubContent>
    </Sub>
  );
}

/** The actions, and the drawers some of them open. */
function useActions() {
  const [adding, setAdding] = useState<NewRecord>();
  const [past, setPast] = useState<LocalEntity>();
  const [asked, setAsked] = useState<ValueToChoose>();
  const [wrong, setWrong] = useState<Invoice>();
  const [target, setTarget] = useState<LocalEntity>();
  return {
    actionsOf: useRecordActions(setAdding, setPast, setAsked, setWrong, setTarget),
    drawers: (
      <>
        {adding && (
          <CreateDialog {...adding} open onOpenChange={(open) => !open && setAdding(undefined)} />
        )}
        {asked && <ValueDialog {...asked} onClose={() => setAsked(undefined)} />}
        {wrong && <CancelInvoice invoice={wrong} onClose={() => setWrong(undefined)} />}
        {target && <CopyTasks project={target} onClose={() => setTarget(undefined)} />}
        {past && <HistoryDrawer id={past.id} onClose={() => setPast(undefined)} />}
      </>
    ),
  };
}

/** What is rarely needed, at the top right of every record. */
export function RecordMenu({ entity }: { entity: LocalEntity }) {
  const { actionsOf, drawers } = useActions();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={t("More actions")} />}
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <Actions groups={actionsOf(entity, true)} kit={dropdownKit} />
        </DropdownMenuContent>
      </DropdownMenu>
      {drawers}
    </>
  );
}

function isText(target: Element) {
  const field = target.closest("input, textarea, [contenteditable]");
  // Within a text, a badge is a thing of its own. Browsers select it with the click.
  if (field?.getAttribute("contenteditable") === "false") return false;
  return field !== null || Boolean(getSelection()?.toString());
}

interface MenuAreaProps {
  className?: string;
  children: ReactNode;
}

/**
 * Within it, a right click on anything with `data-record`, or a finger that rests on it, opens a menu for that record. A finger
 * that moves after a moment drags instead, see `HoldSensor`. There is only one
 * for a whole page, so that long lists stay fast. Elsewhere, and in texts, the browser shows its own.
 */
export function RecordMenuArea({ className, children }: MenuAreaProps) {
  const client = useClient();
  const { actionsOf, drawers } = useActions();
  const [entity, setEntity] = useState<LocalEntity>();

  const pressed = useRef<HTMLElement>(null);

  type BaseEvent = { preventBaseUIHandler: () => void };
  function look(event: (MouseEvent | TouchEvent) & BaseEvent) {
    const target = event.target as Element;
    const id = target.closest<HTMLElement>("[data-record]")?.dataset.record;
    const found = id && event.currentTarget.contains(target) ? client.get(id) : undefined;
    // A category is only a name: all there is to do with it is next to it.
    if (found && found.type !== "category" && !isText(target)) {
      setEntity(found);
      pressed.current = target.closest<HTMLElement>("[data-record]");
    } else event.preventBaseUIHandler();
  }

  /** The browser still takes it for a tap when the finger lets go, on the link or beside the menu. */
  function onOpenChange(open: boolean, { event }: { event: Event }) {
    // So that nobody has to guess what the menu is about.
    pressed.current?.toggleAttribute("data-has-menu", open);
    if (!open || event.type !== "touchstart") return;
    feelPress();
    const letGo = (end: Event) => end.cancelable && end.preventDefault();
    event.target?.addEventListener("touchend", letGo, { once: true, passive: false });
  }

  return (
    <>
      <ContextMenu onOpenChange={onOpenChange}>
        <ContextMenuTrigger
          className={`select-auto ${className ?? ""}`}
          onContextMenu={look}
          onTouchStart={look}
        >
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-56">
          {entity && <Actions groups={actionsOf(entity)} kit={contextKit} />}
        </ContextMenuContent>
      </ContextMenu>
      {drawers}
    </>
  );
}
