import { arrayMove, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Json } from "@unite/contracts";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  CopyPlusIcon,
  GripVerticalIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { offerUndo } from "@/hooks/use-undo";
import {
  type ConfigNode,
  chosenLayout,
  emptyValue,
  isAt,
  isInside,
  isSimple,
  layoutsOf,
  nameOfNode,
  type Path,
  summaryOf,
  withLayout,
} from "@/lib/assets";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { showPage } from "./asset-pages";
import {
  type ConfigFieldProps,
  ConfigInput,
  ConfigParts,
  idOfField,
  useAround,
} from "./config-form";
import { SortableRows } from "./sortable-rows";

/** Each has a name of its own for as long as the form is there, so that it stays the same one while it is moved. */
function useKeys(count: number) {
  const keys = useRef<string[]>([]);
  while (keys.current.length < count) keys.current.push(crypto.randomUUID());
  keys.current.length = count;
  return keys;
}

/** Any number of the same, in an order people choose: the slides of a deck, or the rows of a table. */
export function ConfigList({
  node,
  value,
  path,
  onChange,
  label,
}: ConfigFieldProps & { label: string }) {
  const { pointed, pictures, problems } = useAround();
  const items = Array.isArray(value) ? value : [];
  const item = node.items ?? {};
  const keys = useKeys(items.length);
  const [open, setOpen] = useState<string>();
  useEffect(() => {
    const index = pointed && isStart(path, pointed) ? pointed[path.length] : undefined;
    if (typeof index === "number") setOpen(keys.current[index]);
  }, [pointed, keys]);

  const change = (next: Json[], nextKeys: string[]) => {
    keys.current = nextKeys;
    onChange(next);
  };
  const move = (from: number, to: number) =>
    change(arrayMove(items, from, to), arrayMove(keys.current, from, to));
  const insert = (index: number, added: Json) => {
    const key = crypto.randomUUID();
    change(items.toSpliced(index, 0, added), keys.current.toSpliced(index, 0, key));
    setOpen(key);
  };
  const remove = (index: number) => {
    change(items.toSpliced(index, 1), keys.current.toSpliced(index, 1));
    if (!isSimple(item)) offerUndo(t("Removed"), () => onChange(items));
  };

  const isFull = items.length >= (node.maxItems ?? Number.POSITIVE_INFINITY);
  const canRemove = items.length > (node.minItems ?? 0);
  // Only where each of them is a page of its own.
  const shown = item.kind === "variants" && pictures.length === items.length ? pictures : [];
  const isShown = shown.length > 0;
  useEffect(() => {
    if (open && isShown) showPage(keys.current.indexOf(open));
  }, [open, isShown, keys]);
  const nameOf = (index: number) =>
    summaryOf(item, items[index]) || `${nameOfItem(item, items[index]) || label} ${index + 1}`;
  const names = new Map(keys.current.map((key, index) => [key, nameOf(index)]));

  return (
    <div className="flex flex-col gap-1.5">
      <SortableRows
        ids={[...keys.current]}
        names={names}
        onDrop={({ id, overId }) => move(keys.current.indexOf(id), keys.current.indexOf(overId))}
      >
        <ol aria-label={label} className="flex flex-col gap-1.5 empty:hidden">
          {items.map((each, index) => {
            const key = keys.current[index] ?? "";
            const at: Path = [...path, index];
            const own = {
              node: item,
              value: each,
              path: at,
              onChange: (next: Json) => onChange(items.with(index, next)),
            };
            const frame = { id: key, name: nameOf(index) };
            if (isSimple(item)) {
              return (
                <Sortable key={key} {...frame}>
                  {(handle) => (
                    <>
                      {handle}
                      <SimpleItem
                        {...own}
                        label={`${label} ${index + 1}`}
                        onRemove={canRemove ? () => remove(index) : undefined}
                      />
                    </>
                  )}
                </Sortable>
              );
            }
            return (
              <Sortable key={key} {...frame} isCard>
                {(handle) => (
                  <Item
                    handle={handle}
                    {...own}
                    number={index + 1}
                    picture={shown[index]}
                    isOpen={open === key}
                    onOpenChange={(next) => setOpen(next ? key : undefined)}
                    isWrong={problems.some((problem) => isInside(problem, at))}
                  >
                    <DropdownMenuItem
                      disabled={isFull}
                      onClick={() => insert(index + 1, structuredClone(each))}
                    >
                      <CopyPlusIcon />
                      {t("Duplicate")}
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={index === 0} onClick={() => move(index, index - 1)}>
                      <ArrowUpIcon />
                      {t("Move up")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={index === items.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDownIcon />
                      {t("Move down")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={!canRemove}
                      onClick={() => remove(index)}
                    >
                      <Trash2Icon />
                      {t("Remove")}
                    </DropdownMenuItem>
                  </Item>
                )}
              </Sortable>
            );
          })}
        </ol>
      </SortableRows>
      {!isFull && (
        <AddItem node={item} label={label} onAdd={(added) => insert(items.length, added)} />
      )}
    </div>
  );
}

const isStart = (path: Path, whole: Path) => path.every((step, index) => whole[index] === step);

const nameOfItem = (node: ConfigNode, value: Json | undefined) =>
  nameOfNode((node.kind === "variants" && chosenLayout(node, value)?.node) || node);

interface AddItemProps {
  node: ConfigNode;
  label: string;
  onAdd: (value: Json) => void;
}

function AddItem({ node, label, onAdd }: AddItemProps) {
  const layouts = layoutsOf(node);
  const button = (
    <Button
      variant="outline"
      size="sm"
      className="self-start"
      aria-label={t("Add: {name}", { name: label })}
    />
  );
  const face = (
    <>
      <PlusIcon data-icon="inline-start" />
      {t("Add")}
    </>
  );
  if (!layouts.length)
    return (
      <Button {...button.props} onClick={() => onAdd(emptyValue(node))}>
        {face}
      </Button>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={button}>{face}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 min-w-48">
        {layouts.map(({ layout, node: each }) => (
          <DropdownMenuItem key={layout} onClick={() => onAdd(withLayout(node, undefined, layout))}>
            {nameOfNode(each, layout)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface SortableProps {
  id: string;
  name: string;
  isCard?: boolean;
  children: (handle: ReactNode) => ReactNode;
}

/** With a handle in front, which moves it with a mouse, a finger or the keyboard. */
function Sortable({ id, name, isCard, children }: SortableProps) {
  const { attributes, listeners, transform, transition, isDragging, ...sortable } = useSortable({
    id,
  });
  const handle = (
    <Button
      ref={sortable.setActivatorNodeRef}
      variant="ghost"
      size="icon-xs"
      className={cn(
        "shrink-0 cursor-grab touch-none text-muted-foreground/60",
        isCard ? "ml-1" : "mt-1.5 -ml-1",
      )}
      {...attributes}
      {...listeners}
      aria-label={t("Move {name}", { name })}
    >
      <GripVerticalIcon />
    </Button>
  );
  return (
    <li
      ref={sortable.setNodeRef}
      className={cn(
        "flex min-w-0 items-start gap-0.5",
        isCard && "rounded-xl border bg-card",
        isDragging && "relative z-10 bg-muted",
      )}
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}
    >
      {children(handle)}
    </li>
  );
}

interface SimpleItemProps extends ConfigFieldProps {
  label: string;
  onRemove: (() => void) | undefined;
}

/** One line of a list needs no name and nothing to unfold. */
function SimpleItem({ label, onRemove, ...own }: SimpleItemProps) {
  const { asset, problems } = useAround();
  const isWrong = problems.some((problem) => isAt(problem, own.path));
  return (
    <>
      <div className="min-w-0 flex-1">
        <span className="sr-only" id={`${idOfField(asset, own.path)}-label`}>
          {label}
        </span>
        <ConfigInput {...own} name={label} id={idOfField(asset, own.path)} isWrong={isWrong} />
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="mt-0.5 shrink-0 text-muted-foreground"
        aria-label={t("Remove {name}", { name: label })}
        disabled={!onRemove}
        onClick={onRemove}
      >
        <XIcon />
      </Button>
    </>
  );
}

interface ItemProps extends ConfigFieldProps {
  handle: ReactNode;
  number: number;
  picture: string | undefined;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isWrong: boolean;
  /** What can be done with it. */
  children: ReactNode;
}

/** One line that unfolds: what it is, how it begins and, if it is a page, what it looks like. */
function Item({
  handle,
  number,
  picture,
  isOpen,
  onOpenChange,
  isWrong,
  children,
  ...own
}: ItemProps) {
  const { asset } = useAround();
  const { node, value, path } = own;
  const kind = nameOfItem(node, value);
  const summary = summaryOf(node, value);
  return (
    <Collapsible open={isOpen} onOpenChange={onOpenChange} className="flex min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 items-center gap-0.5">
        {handle}
        <CollapsibleTrigger
          id={idOfField(asset, path)}
          className="group flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg py-1.5 pl-1 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <ChevronRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-90"
          />
          {picture && (
            <img
              src={`data:image/webp;base64,${picture}`}
              alt=""
              className="h-8 w-14 shrink-0 rounded-sm border bg-muted object-contain"
            />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{summary || kind || t("Empty")}</span>
            {kind && summary && (
              <span className="truncate text-muted-foreground text-xs">
                {number} · {kind}
              </span>
            )}
          </span>
          {isWrong && (
            <TriangleAlertIcon
              aria-label={t("Something is wrong here")}
              className="ml-auto size-4 shrink-0 text-destructive"
            />
          )}
        </CollapsibleTrigger>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="mr-1 shrink-0 text-muted-foreground"
                aria-label={t("More actions")}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            {children}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CollapsibleContent>
        <div className="flex flex-col gap-4 px-3 pt-2 pb-4">
          <ConfigParts {...own} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
