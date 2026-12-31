import type { AssetProblem, Json } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { createContext, useContext, useEffect, useId, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useConfigField } from "@/hooks/use-assets";
import {
  type Asset,
  type ConfigNode,
  chosenLayout,
  describeProblem,
  hintOfNode,
  isAt,
  layoutsOf,
  nameOfConfigOption,
  nameOfNode,
  type Path,
  partOf,
  partsOf,
  withLayout,
  withPart,
} from "@/lib/assets";
import { fromInput, toInput } from "@/lib/fields";
import { t } from "@/lib/i18n";
import { type Pointed, usePointed } from "@/lib/pointed";
import { cn } from "@/lib/utils";
import { ConfigList } from "./config-list";
import { PictureInput } from "./picture-input";
import { Mark } from "./presence";

interface Around {
  asset: Asset;
  problems: readonly AssetProblem[];
  /** The pages as pictures, if each of them is one item of a list. */
  pictures: readonly string[];
  pointed: Path | undefined;
}

const AroundContext = createContext<Around | undefined>(undefined);
export function useAround() {
  const around = useContext(AroundContext);
  if (!around) throw new Error("There is no ConfigForm around it");
  return around;
}

export const idOfField = (asset: Pick<LocalEntity, "id">, path: Path) =>
  `config-${asset.id}-${path.join(".")}`;

interface ConfigFormProps extends Omit<Around, "pointed"> {
  schema: ConfigNode;
}

/** Everything that can be said on an asset. Which fields there are says the template. */
export function ConfigForm({ schema, asset, problems, pictures }: ConfigFormProps) {
  const pointed = usePointed();
  const isHere = pointed?.id === asset.id;
  useShowPointed(isHere ? pointed : undefined, asset);
  return (
    <AroundContext
      value={{ asset, problems, pictures, pointed: isHere ? pointed.path : undefined }}
    >
      <FieldGroup className="gap-5">
        {partsOf(schema).map(([name, node]) => (
          <TopField key={name} asset={asset} name={name} node={node} />
        ))}
      </FieldGroup>
    </AroundContext>
  );
}

/** Once what it is in has unfolded, the field itself, or the closest there is around it. */
function useShowPointed(pointed: Pointed | undefined, asset: Asset) {
  useEffect(() => {
    if (!pointed) return;
    const timer = setTimeout(() => {
      for (let { path } = pointed; path.length; path = path.slice(0, -1)) {
        const found = document.getElementById(idOfField(asset, path));
        if (!found) continue;
        found.scrollIntoView({ block: "center", behavior: "smooth" });
        found.focus({ preventScroll: true });
        return;
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [pointed, asset]);
}

function TopField({ asset, name, node }: { asset: Asset; name: string; node: ConfigNode }) {
  const { value, onChange, onFocus, onBlur } = useConfigField(asset, name);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: only hears of what happens to the inputs in it
    <div
      className="relative"
      onFocus={onFocus}
      onBlur={({ currentTarget, relatedTarget }) =>
        !currentTarget.contains(relatedTarget as Node | null) && onBlur()
      }
    >
      <ConfigField node={node} name={name} value={value} path={[name]} onChange={onChange} />
      <Mark id={asset.id} field={`config.${name}`} />
    </div>
  );
}

export interface ConfigFieldProps {
  node: ConfigNode;
  /** What it is called in the config, if it has no other name. */
  name?: string;
  value: Json | undefined;
  path: Path;
  onChange: (value: Json) => void;
}

/** What fits next to its name. */
const isShort = ({ kind }: ConfigNode) =>
  ["number", "money", "day", "choice", "flag"].includes(kind ?? "");

/** One field with its name, or a group of them. */
export function ConfigField(props: ConfigFieldProps) {
  const { node, name, value, path } = props;
  const { asset, problems } = useAround();
  const id = idOfField(asset, path);
  const label = nameOfNode(node, name);
  const hint = hintOfNode(node);
  if (node.kind === "group" || node.kind === "variants") {
    return (
      <fieldset id={id} tabIndex={-1} className="flex min-w-0 flex-col gap-3 outline-none">
        <legend className="mb-3 font-medium text-sm">{label}</legend>
        {hint && <FieldDescription className="-mt-3">{hint}</FieldDescription>}
        <div className="flex flex-col gap-4 border-l pl-3">
          <ConfigParts {...props} />
        </div>
      </fieldset>
    );
  }
  const wrong = <Wrong path={path} problems={problems} />;
  if (node.kind === "list") {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <div id={id} tabIndex={-1} className="flex items-baseline gap-2 outline-none">
          <h3 className="font-medium text-sm">{label}</h3>
          <Amount count={Array.isArray(value) ? value.length : 0} max={node.maxItems} />
        </div>
        {hint && <FieldDescription>{hint}</FieldDescription>}
        {wrong}
        <ConfigList {...props} label={label} />
      </div>
    );
  }
  const isWrong = problems.some((problem) => isAt(problem, path));
  if (isShort(node)) {
    return (
      <Field orientation="horizontal" data-invalid={isWrong || undefined} className="flex-wrap">
        <FieldLabel
          htmlFor={id}
          className="w-28 flex-none! font-normal text-muted-foreground sm:w-36"
        >
          {label}
        </FieldLabel>
        <div className="min-w-32 flex-1">
          <ConfigInput {...props} id={id} isWrong={isWrong} />
        </div>
        {hint && <FieldDescription className="basis-full text-xs">{hint}</FieldDescription>}
        {wrong}
      </Field>
    );
  }
  return (
    <Field data-invalid={isWrong || undefined} className="gap-1.5">
      <div className="flex items-baseline gap-2">
        <FieldLabel htmlFor={id} className="font-normal text-muted-foreground">
          {label}
        </FieldLabel>
        <Amount
          count={typeof value === "string" ? value.length : 0}
          max={node.kind === "image" ? undefined : node.maxLength}
        />
      </div>
      <ConfigInput {...props} id={id} isWrong={isWrong} />
      {hint && <FieldDescription className="text-xs">{hint}</FieldDescription>}
      {wrong}
    </Field>
  );
}

/** From where on people want to know how much room is left. */
const NEARLY = 0.8;

/** Nothing is ever cut off. So it says when it gets too much. */
function Amount({ count, max }: { count: number; max: number | undefined }) {
  if (!max || count < max * NEARLY) return null;
  return (
    <span
      className={cn(
        "ml-auto text-xs tabular-nums",
        count > max ? "font-medium text-destructive" : "text-muted-foreground",
      )}
    >
      {count}/{max}
    </span>
  );
}

function Wrong({ path, problems }: { path: Path; problems: readonly AssetProblem[] }) {
  const here = problems.filter((problem) => isAt(problem, path));
  if (!here.length) return null;
  return <FieldError className="text-xs">{here.map(describeProblem).join(" ")}</FieldError>;
}

/** The fields inside of a group, or of the layout somebody has chosen. */
export function ConfigParts({ node, value, path, onChange }: ConfigFieldProps) {
  const chosen = node.kind === "variants" ? chosenLayout(node, value) : undefined;
  return (
    <>
      {chosen && (
        <LayoutPicker
          node={node}
          layout={chosen.layout}
          onChange={(layout) => onChange(withLayout(node, value, layout))}
        />
      )}
      {partsOf(chosen?.node ?? node).map(([name, part]) => (
        <ConfigField
          key={name}
          node={part}
          name={name}
          value={partOf(value, name)}
          path={[...path, name]}
          onChange={(next) =>
            onChange(withPart(chosen ? { ...asLayout(value, chosen.layout) } : value, name, next))
          }
        />
      ))}
    </>
  );
}

/** Whoever fills in the first one has chosen it by that. */
const asLayout = (value: Json | undefined, layout: string) => ({
  ...(value && typeof value === "object" && !Array.isArray(value) ? value : {}),
  layout,
});

interface LayoutPickerProps {
  node: ConfigNode;
  layout: string;
  onChange: (layout: string) => void;
}

function LayoutPicker({ node, layout, onChange }: LayoutPickerProps) {
  const id = useId();
  const items = layoutsOf(node).map((each) => ({
    value: each.layout,
    label: nameOfNode(each.node, each.layout),
  }));
  return (
    <Field orientation="horizontal">
      <FieldLabel
        htmlFor={id}
        className="w-28 flex-none! font-normal text-muted-foreground sm:w-36"
      >
        {t("Layout")}
      </FieldLabel>
      <Choose id={id} items={items} value={layout} onChange={onChange} />
    </Field>
  );
}

interface ChooseProps {
  id: string;
  items: { value: string; label: string }[];
  value: string;
  isWrong?: boolean;
  onChange: (value: string) => void;
}

const Choose = ({ id, items, value, isWrong, onChange }: ChooseProps) => (
  <Select items={items} value={value} onValueChange={(next) => next !== null && onChange(next)}>
    <SelectTrigger id={id} aria-invalid={isWrong || undefined} className="min-w-0 flex-1 w-full">
      <SelectValue />
    </SelectTrigger>
    <SelectContent align="start" alignItemWithTrigger={false}>
      {items.map((item) => (
        <SelectItem key={item.value} value={item.value}>
          {item.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

interface ConfigInputProps extends ConfigFieldProps {
  id: string;
  isWrong: boolean;
}

/** The input alone, for everything that is no list and no group. */
export function ConfigInput({ node, name, value, onChange, id, isWrong }: ConfigInputProps) {
  const { asset } = useAround();
  const text = typeof value === "string" ? value : "";
  const own = { id, "aria-invalid": isWrong || undefined };
  switch (node.kind) {
    case "text":
      return (
        <Textarea
          {...own}
          rows={2}
          value={text}
          onChange={({ target }) => onChange(target.value)}
          className="min-h-14 py-2"
        />
      );
    case "number":
    case "money":
      return (
        <NumberInput
          {...own}
          isMoney={node.kind === "money"}
          value={typeof value === "number" ? value : 0}
          onChange={onChange}
        />
      );
    case "day":
      return (
        <Input
          {...own}
          type="date"
          value={text}
          // Somebody is still typing the year.
          onChange={({ target }) =>
            (!target.value || target.value >= "1900") && onChange(target.value)
          }
        />
      );
    case "flag":
      return (
        <span className="flex h-9 items-center">
          <Checkbox
            {...own}
            checked={value === true}
            onCheckedChange={(next) => onChange(next === true)}
          />
        </span>
      );
    case "choice":
      return (
        <Choose
          id={id}
          isWrong={isWrong}
          items={(node.enum ?? []).map((option) => ({
            value: option,
            label: nameOfConfigOption(node, option),
          }))}
          value={text}
          onChange={onChange}
        />
      );
    case "image":
      return (
        <PictureInput
          id={id}
          value={text}
          label={nameOfNode(node, name)}
          targetId={asset.id}
          near={asset.data.aboutId}
          onChange={onChange}
        />
      );
    default:
      return (
        <Input
          {...own}
          autoComplete="off"
          value={text}
          // Something pasted can have several lines, and there is only one here.
          onChange={({ target }) => onChange(target.value.replace(/[\r\n]+/g, " "))}
        />
      );
  }
}

interface NumberInputProps {
  id: string;
  isMoney: boolean;
  value: number;
  "aria-invalid": true | undefined;
  onChange: (value: number) => void;
}

/** What is typed stays as it is until somebody leaves: "1.5" on the way to "1.55" is a number as well. */
function NumberInput({ isMoney, value, onChange, ...own }: NumberInputProps) {
  const field = {
    name: "",
    label: "",
    required: true,
    kind: isMoney ? "money" : "number",
  } as const;
  const [draft, setDraft] = useState<string>();
  const change = (text: string) => {
    setDraft(text);
    const next = fromInput(field, text);
    if (typeof next === "number") onChange(next);
  };
  return (
    <Input
      {...own}
      inputMode="decimal"
      autoComplete="off"
      aria-invalid={
        (draft !== undefined && fromInput(field, draft) === undefined) || own["aria-invalid"]
      }
      value={draft ?? toInput(field, value)}
      onChange={({ target }) => change(target.value)}
      onBlur={() => setDraft(undefined)}
    />
  );
}
