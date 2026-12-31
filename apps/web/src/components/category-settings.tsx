import { arrayMove } from "@dnd-kit/sortable";
import { type CategoryKind, categoryColors } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, EllipsisIcon, MergeIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell } from "@/components/ui/table";
import { useCategories } from "@/hooks/use-categories";
import { useClient, useList } from "@/hooks/use-sync";
import { offerUndo } from "@/hooks/use-undo";
import {
  type Category,
  categoryFills,
  colorNames,
  deleteCategory,
  recordsIn,
} from "@/lib/categories";
import { fieldOf } from "@/lib/fields";
import { n, t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { cn } from "@/lib/utils";
import { CategoryDot, CategoryName } from "./category-dot";
import {
  Panel,
  PanelContent,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelTitle,
} from "./panel";
import { Mark } from "./presence";
import { QuietInput } from "./quiet-input";
import { SettingsCard } from "./settings-card";
import { type Drop, SortableRow, SortableRows } from "./sortable-rows";

/** What money is sorted by. Everybody can change it, and it is the same for all. */
export const CategorySettings = () => (
  <>
    <SettingsCard
      title={t("Expenses")}
      description={t("What you spend money on. For every bill and forecast.")}
    >
      <Categories kind="expense" />
    </SettingsCard>
    <SettingsCard
      title={t("Income")}
      description={t("Also for opportunities, proposals and invoices, from one to the next.")}
    >
      <Categories kind="income" />
    </SettingsCard>
  </>
);

/** What somebody is about to do with one of them. */
interface Plan {
  category: Category;
  isMerge: boolean;
}

function Categories({ kind }: { kind: CategoryKind }) {
  const client = useClient();
  const categories = useCategories(kind);
  /** Shown at once, until it has been stored. */
  const [held, setHeld] = useState<string[]>();
  const [plan, setPlan] = useState<Plan>();
  const shown = held
    ? held.flatMap((id) => categories.find((each) => each.id === id) ?? [])
    : categories;
  async function move({ id, overId }: Drop) {
    const ids = categories.map((each) => each.id);
    const order = arrayMove(ids, ids.indexOf(id), ids.indexOf(overId));
    setHeld(order);
    const afterId = order[order.indexOf(id) - 1] ?? null;
    await client.move("category", id, afterId, categories).finally(() => setHeld(undefined));
  }
  return (
    <div className="flex w-full flex-col gap-2 max-sm:-mx-4 max-sm:w-auto">
      <SortableRows
        ids={shown.map(({ id }) => id)}
        names={new Map(shown.map((each) => [each.id, titleOf(each)]))}
        onDrop={(drop) => void move(drop)}
      >
        <Table>
          <TableBody>
            {shown.map((category) => (
              <CategoryRow key={category.id} category={category} onPlan={setPlan} />
            ))}
          </TableBody>
        </Table>
      </SortableRows>
      <NewCategory kind={kind} categories={categories} />
      {plan && <RemovePanel key={plan.category.id} {...plan} onClose={() => setPlan(undefined)} />}
    </div>
  );
}

const titleField = fieldOf("category", "title");

function CategoryRow({ category, onPlan }: { category: Category; onPlan: (plan: Plan) => void }) {
  const client = useClient();
  const { id, data } = category;
  const title = titleOf(category);
  const count = useCount(category);
  // What a workspace starts with is read in the language of whoever looks, and is only stored once somebody renames it.
  const named = { ...category, data: { ...data, title } } as LocalEntity;
  const remove = async () => {
    if (count) return onPlan({ category, isMerge: false });
    const undo = await deleteCategory(client, category, null);
    offerUndo(t("“{title}” was deleted", { title }), () => void undo());
  };
  return (
    <SortableRow id={id} name={title}>
      <TableCell className="w-10 px-0 py-1">
        <ColorPicker category={category} />
      </TableCell>
      <TableCell className="w-full max-w-0 px-0 py-1">
        {titleField && <QuietInput entity={named} field={titleField} />}
      </TableCell>
      <TableCell className="py-1 text-right text-muted-foreground text-xs tabular-nums max-sm:hidden">
        {data.isPassedOn && <span className="mr-3">{t("Passed on")}</span>}
        <span title={n(count, "{n} record", "{n} records")} className="inline-block min-w-5">
          {count || ""}
        </span>
      </TableCell>
      <TableCell className="w-9 px-0 py-1">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("More about {title}", { title })}
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-64 max-w-80">
            <DropdownMenuCheckboxItem
              checked={data.isPassedOn}
              onCheckedChange={(isPassedOn) => void client.update("category", id, { isPassedOn })}
            >
              <span className="flex flex-col">
                {t("Only passed on")}
                <span className="text-muted-foreground text-xs">
                  {t("In no sum, such as VAT for the tax office")}
                </span>
              </span>
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onPlan({ category, isMerge: true })}>
              <MergeIcon />
              {t("Merge into another…")}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => void remove()}>
              <Trash2Icon />
              {count ? t("Delete…") : t("Delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </SortableRow>
  );
}

/** How many records are in it, always up to date. */
function useCount(category: Category) {
  useList("income");
  useList("expense");
  useList("invoice");
  useList("proposal");
  useList("opportunity");
  return recordsIn(useClient(), category).length;
}

function ColorPicker({ category: { id, data } }: { category: Category }) {
  const client = useClient();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="relative w-fit">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("Colour: {name}", { name: t(colorNames[data.color]) })}
            />
          }
        >
          <CategoryDot color={data.color} className="size-3.5" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-2">
          <fieldset aria-label={t("Colour")} className="grid grid-cols-4 gap-1">
            {categoryColors.map((color) => (
              <Button
                key={color}
                variant="ghost"
                size="icon"
                aria-label={t(colorNames[color])}
                aria-pressed={color === data.color}
                title={t(colorNames[color])}
                onClick={() => {
                  setIsOpen(false);
                  void client.update("category", id, { color });
                }}
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-white",
                    categoryFills[color],
                  )}
                >
                  {color === data.color && <CheckIcon className="size-3.5" />}
                </span>
              </Button>
            ))}
          </fieldset>
        </PopoverContent>
      </Popover>
      <Mark id={id} field="color" />
    </div>
  );
}

/** Written right here, one after the other. */
function NewCategory({
  kind,
  categories,
}: {
  kind: CategoryKind;
  categories: readonly Category[];
}) {
  const client = useClient();
  const [title, setTitle] = useState("");
  const name = title.trim();
  const isThere = categories.some((each) => titleOf(each).toLowerCase() === name.toLowerCase());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name || isThere) return;
    setTitle("");
    void client.create("category", { title: name, kind });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-40 flex-1"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("New category")}
          aria-label={t("New category")}
          aria-invalid={isThere}
          maxLength={500}
          enterKeyHint="done"
        />
        <Button type="submit" variant="outline" disabled={!name || isThere}>
          <PlusIcon data-icon="inline-start" />
          {t("Add")}
        </Button>
      </div>
      {isThere && (
        <p role="alert" className="px-3 text-destructive text-sm">
          {t("There is one with this name already.")}
        </p>
      )}
    </form>
  );
}

/** Asks where to put what is in it. To merge two is the same: one of them is gone afterwards. */
function RemovePanel({ category, isMerge, onClose }: Plan & { onClose: () => void }) {
  const client = useClient();
  const id = useId();
  const others = useCategories(category.data.kind).filter((each) => each.id !== category.id);
  const [into, setInto] = useState("");
  const target = others.find((each) => each.id === into);
  const count = useCount(category);
  const title = titleOf(category);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    onClose();
    const undo = await deleteCategory(client, category, target?.id ?? null);
    offerUndo(
      target
        ? t("“{title}” is part of “{other}” now", { title, other: titleOf(target) })
        : t("“{title}” was deleted", { title }),
      () => void undo(),
    );
  };
  return (
    <Panel open onOpenChange={(open) => !open && onClose()}>
      <PanelContent hasClose={false}>
        <PanelHeader>
          <PanelTitle>
            {isMerge ? t("Merge “{title}”", { title }) : t("Delete “{title}”", { title })}
          </PanelTitle>
          <PanelDescription>
            {n(count, "{n} record is in it.", "{n} records are in it.")}
          </PanelDescription>
        </PanelHeader>
        <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col">
          <FieldGroup className="flex-1 overflow-y-auto px-6 pb-6 max-md:pt-4">
            <Field>
              <FieldLabel htmlFor={id}>{isMerge ? t("Merge into") : t("Move them to")}</FieldLabel>
              <Select value={into || null} onValueChange={(next) => setInto(next ?? "")}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue>
                    {() =>
                      target ? (
                        <CategoryName category={target} />
                      ) : (
                        <span className="text-muted-foreground">
                          {isMerge ? t("Choose a category") : t("Without category")}
                        </span>
                      )
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {!isMerge && <SelectItem value={null}>{t("Without category")}</SelectItem>}
                    {others.map((each) => (
                      <SelectItem key={each.id} value={each.id}>
                        <CategoryName category={each} />
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <PanelFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              variant={isMerge ? "default" : "destructive"}
              disabled={isMerge && !target}
            >
              {isMerge ? t("Merge") : t("Delete category")}
            </Button>
          </PanelFooter>
        </form>
      </PanelContent>
    </Panel>
  );
}
