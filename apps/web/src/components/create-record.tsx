import {
  type AutomationOccasion,
  canStartItself,
  categorySources,
  type EntityData,
  type EntityDataByType,
  type EntityType,
  entityDefinitions,
  hasBody,
  missingFor,
  withSubject,
} from "@unite/contracts";
import { PaperclipIcon, PlusIcon, XIcon } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useStart } from "@/hooks/use-automations";
import { type DraftFile, useCreate } from "@/hooks/use-create";
import { useClient } from "@/hooks/use-sync";
import { useUrlsIn } from "@/hooks/use-text-files";
import { today } from "@/hooks/use-today";
import { suggestedCategory } from "@/lib/categories";
import {
  type Field as AnyField,
  fieldOf,
  fieldsOf,
  fittingField,
  fromInput,
  isTitle,
  isUseful,
  labelFor,
  titleFieldOf,
  toInput,
} from "@/lib/fields";
import { describeSize } from "@/lib/files";
import { t } from "@/lib/i18n";
import { hrefOf, newNameOf } from "@/lib/links";
import { navigate } from "@/lib/route";
import { isElsewhere } from "@/lib/schedule";
import { AnyInput, maxLengthOf } from "./field-input";
import { DropZone } from "./file-drop";
import {
  Panel,
  PanelClose,
  PanelContent,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelTitle,
} from "./panel";
import { OffersForNew, useOffersForNew } from "./record-automations";
import { NewAsset } from "./template-picker";

/** The editor is large, so it only comes when somebody makes something. */
const DraftEditor = lazy(() => import("./draft-editor"));

/** What people think of first. Everything else follows below. */
const first: Partial<Record<EntityType, string[]>> = {
  task: ["status", "assigneeId", "dueOn", "rhythm", "projectId"],
  meeting: ["type", "startsAt", "on", "location"],
  project: ["status", "ownerId", "area"],
  idea: ["need"],
  feedback: ["companyId", "contactId", "meetingId", "at", "alsoAt"],
  invoice: ["companyId", "contactId", "servedFrom", "servedUntil", "projectId", "categoryId"],
  income: ["amount", "tax", "dueOn", "rhythm", "endsOn", "categoryId", "probability", "paidOn"],
  expense: [
    "amount",
    "tax",
    "isForecast",
    "dueOn",
    "rhythm",
    "endsOn",
    "categoryId",
    "paidOn",
    "companyId",
  ],
};

/** Follow from something else, or make no sense before there is a record. */
const later = new Set(["recurringId", "recurringOn", "settledUntil", "startsItself"]);
/** To be accepted, an idea needs something it leads to. */
const isLater = (type: EntityType, { name }: AnyField) =>
  later.has(name) ||
  (type === "idea" && name === "status") ||
  // Who enters a bill is sure of it.
  (type === "expense" && name === "probability") ||
  // The rest follows from who gets it, or is on its page.
  (type === "invoice" && !first.invoice?.includes(name));

function suggested(type: EntityType, preset: Record<string, unknown>): Record<string, string> {
  if (type === "income" || type === "expense") return { dueOn: today() };
  // Mostly, somebody makes it right before it begins.
  const field = type === "meeting" && !preset.on && !preset.startsAt && fieldOf(type, "startsAt");
  return field ? { startsAt: toInput(field, new Date().toISOString()) } : {};
}

function fieldsToFill(type: EntityType) {
  const names = first[type] ?? [];
  const rank = ({ name }: AnyField) => (names.includes(name) ? names.indexOf(name) : names.length);
  return fieldsOf(type)
    .filter((field) => !isTitle(field) && !isLater(type, field))
    .toSorted((a, b) => rank(a) - rank(b));
}

/** The rest of an invoice is on its page. */
export const openInvoice = (id: string) => navigate(hrefOf({ type: "invoice", id }));

/** Whoever has made one wants to start it, or to see when it will. */
const openAutomation = (id: string) => navigate(hrefOf({ type: "automation", id }));

export interface CreateDialogProps {
  type: EntityType;
  /** What the new record already knows, for example the company it was added to. */
  preset?: Record<string, unknown> | undefined;
  /** The record it comes out of, such as the meeting where a task came up. */
  sourceId?: string | undefined;
  /** What is in the fields to begin with, as somebody would type it. */
  suggest?: Record<string, string>;
  title?: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Whoever asked for it goes on with it. Otherwise, a note says that it is there. */
  onCreated?: (id: string) => void;
}

/**
 * The one way to make something new. It comes from the right, over the page somebody is on, so that they
 * can say everything at once and are still where they were afterwards.
 */
export function CreateDialog(props: CreateDialogProps) {
  const { type, preset, open, onOpenChange } = props;
  // It begins with a template, and not with its fields.
  if (type === "asset")
    return <NewAsset aboutId={preset?.aboutId as string} open={open} onOpenChange={onOpenChange} />;
  return <CreatePanel {...props} />;
}

function CreatePanel({
  type,
  open,
  onOpenChange,
  title = newNameOf(type),
  description,
  onCreated = type === "automation" ? openAutomation : undefined,
  ...form
}: CreateDialogProps) {
  const start = useRef<HTMLTextAreaElement>(null);
  const [hasContent, setHasContent] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const close = () => {
    setIsAsking(false);
    setHasContent(false);
    onOpenChange(false);
  };
  /** Nobody should lose what they wrote because a finger slipped. Whoever cancels means it. */
  const change = (next: boolean, isDecided: boolean) => {
    if (next) onOpenChange(true);
    else if (hasContent && !isDecided) setIsAsking(true);
    else close();
  };
  return (
    <Panel open={open} onOpenChange={change}>
      <PanelContent
        initialFocus={start}
        hasClose={false}
        isTall
        className="data-[side=right]:sm:max-w-xl"
      >
        <PanelHeader className="pb-2">
          <PanelTitle className="font-normal text-muted-foreground text-sm">{title}</PanelTitle>
          {description && <PanelDescription>{description}</PanelDescription>}
        </PanelHeader>
        <CreateForm
          type={type}
          start={start}
          onDone={close}
          onChange={setHasContent}
          onCreated={onCreated}
          {...form}
        />
      </PanelContent>
      <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
        <AlertDialogContent className="shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Throw away what you have written?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("It has not been created yet, and nothing of it is kept.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep writing")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={close}>
              {t("Throw away")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

interface CreateFormProps
  extends Pick<CreateDialogProps, "type" | "preset" | "suggest" | "sourceId"> {
  start: { current: HTMLTextAreaElement | null };
  onCreated?: ((id: string) => void) | undefined;
  onDone: () => void;
  /** Whether there is anything somebody would miss. */
  onChange: (hasContent: boolean) => void;
}

function startValues({
  type,
  preset = {},
  suggest,
}: Pick<CreateFormProps, "type" | "preset" | "suggest">) {
  const known: Record<string, unknown> = { ...entityDefinitions[type].defaults, ...preset };
  const values = fieldsOf(type).map((field) => [field.name, toInput(field, known[field.name])]);
  return { ...Object.fromEntries(values), ...suggested(type, preset), ...suggest } as Record<
    string,
    string
  >;
}

/** What an automation is for follows from its occasion, see `withSubject`. */
function followingFromWhen(values: Record<string, string>, changed: string) {
  const occasion = values.occasion as AutomationOccasion;
  const data = withSubject({
    ...entityDefinitions.automation.defaults,
    title: "",
    occasion,
    recordType: (values.recordType || null) as Automation["recordType"],
    reaches: (values.reaches || null) as Automation["reaches"],
    meetingType: (values.meetingType || null) as Automation["meetingType"],
  });
  return {
    recordType: data.recordType ?? "",
    reaches: data.reaches ?? "",
    meetingType: data.meetingType ?? "",
    // Whoever says when it is due wants it to happen then.
    ...(changed === "occasion" && { startsItself: canStartItself(occasion) ? "true" : "" }),
  };
}
type Automation = EntityDataByType["automation"];

function CreateForm(props: CreateFormProps) {
  const { type, sourceId, suggest, start, onCreated, onDone, onChange } = props;
  const client = useClient();
  const [preset] = useState(() => ({
    ...(categorySources[type] && {
      categoryId: suggestedCategory(client, type, props.preset ?? {}),
    }),
    ...props.preset,
  }));
  const [values, setValues] = useState(() => startValues({ type, preset, suggest }));
  const [files, setFiles] = useState<DraftFile[]>([]);
  const [isChecked, setIsChecked] = useState(false);
  const { create, draft, isBusy } = useCreate(type, sourceId);
  const inText = useUrlsIn(draft);
  useEffect(() => {
    const mark = () => onChange(true);
    draft.on("update", mark);
    return () => draft.off("update", mark);
  }, [draft, onChange]);
  const add = (file: File) => {
    onChange(true);
    const url = URL.createObjectURL(file);
    setFiles((current) => [...current, { file, url }]);
    return url;
  };
  /** While the drawer closes, the shortcut would still make the same thing again. */
  const isSent = useRef(false);
  const title = titleFieldOf(type);
  /** As long as nobody has said otherwise, the same part of the amount is tax as was suggested. */
  const [taxShare, setTaxShare] = useState(() => Number(suggest?.tax) / Number(suggest?.amount));
  const change = (name: string, value: string) => {
    onChange(true);
    if (name === "tax") setTaxShare(0);
    const field = name === "amount" && fieldOf(type, name);
    const amount = field && fromInput(field, value);
    const follows = taxShare > 0 && typeof amount === "number";
    setValues((current) => ({
      ...current,
      [name]: value,
      ...(type === "automation" && followingFromWhen({ ...current, [name]: value }, name)),
      ...(follows && { tax: ((amount * taxShare) / 100).toFixed(2) }),
      // As long as nobody has said otherwise, it is that of what it comes from.
      ...(categorySources[type]?.includes(name) &&
        !current.categoryId && {
          categoryId: suggestedCategory(client, type, { [name]: value }) ?? "",
        }),
    }));
  };
  const read = (field: AnyField) => fromInput(field, values[field.name] ?? "");
  /** All of it the way it would be made. */
  const known = {
    ...entityDefinitions[type].defaults,
    ...preset,
    ...Object.fromEntries(
      fieldsOf(type).flatMap((field) => {
        const value = read(field);
        return value === undefined ? [] : [[field.name, value]];
      }),
    ),
  } as EntityData;
  const missing = missingFor(type, known);
  const fields = fieldsToFill(type).filter((field) => isUseful(field, known));
  const offers = useOffersForNew(type, known);
  /** What somebody has said about each. A meeting is mostly made to be prepared. */
  const [wishes, setWishes] = useState<Record<string, boolean>>({});
  const chosen = offers.toChoose
    .filter(({ id, data }) => wishes[id] ?? data.occasion === "before_meeting")
    .map(({ id }) => id);
  const startAutomation = useStart();
  const isWrong = (field: AnyField) =>
    isChecked && (read(field) === undefined || field.name === missing?.field);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // One can be open on top of another: a new company for a new project.
    event.stopPropagation();
    const entries = [...(title ? [title] : []), ...fields].map((field) => [
      field.name,
      read(field),
    ]);
    if (missing || entries.some(([, value]) => value === undefined)) {
      setIsChecked(true);
      if (title && isEmpty(values[title.name])) start.current?.focus();
      return;
    }
    if (isSent.current) return;
    isSent.current = true;
    const data = {
      ...preset,
      ...Object.fromEntries(entries),
      // Whoever has chosen a trigger wants it to work.
      ...("startsItself" in known && { startsItself: known.startsItself }),
    };
    const id = await create(data, files, !onCreated).catch((problem: unknown) => {
      isSent.current = false;
      throw problem;
    });
    for (const automationId of chosen) void startAutomation(automationId, id);
    onCreated?.(id);
    onDone();
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.requestSubmit();
      }}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden px-6 pt-1 pb-6">
        {title && (
          <div className="flex flex-col gap-1">
            <Textarea
              ref={start}
              rows={1}
              maxLength={maxLengthOf(type, title)}
              aria-label={title.label}
              aria-invalid={isWrong(title)}
              placeholder={title.label}
              value={values[title.name] ?? ""}
              onChange={({ target }) => change(title.name, target.value.replace(/\n/g, " "))}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (!event.metaKey && !event.ctrlKey) event.currentTarget.form?.requestSubmit();
              }}
              className="min-h-0 resize-none rounded-none border-0 bg-transparent px-0 py-1 font-semibold text-2xl tracking-tight focus-visible:ring-0 aria-invalid:ring-0 md:text-2xl dark:bg-transparent"
            />
            {isWrong(title) && <FieldError>{t("Give it a name first.")}</FieldError>}
          </div>
        )}
        <FieldGroup className="gap-2">
          {fields.map((field) => (
            <Field
              key={field.name}
              orientation="horizontal"
              data-invalid={isWrong(field) || undefined}
              className="@max-[16rem]/field-group:flex-col @max-[16rem]/field-group:items-stretch @max-[16rem]/field-group:gap-1 *:data-[slot=field-label]:flex-none"
            >
              <FieldLabel
                htmlFor={`new-${type}-${field.name}`}
                className="w-28 font-normal text-muted-foreground sm:w-36"
              >
                {labelFor(field, known)}
              </FieldLabel>
              <div className="min-w-0 flex-1">
                <AnyInput
                  id={`new-${type}-${field.name}`}
                  type={type}
                  field={fittingField(field, known)}
                  value={values[field.name] ?? ""}
                  aria-invalid={isWrong(field)}
                  onChange={({ target }) => change(field.name, target.value)}
                />
                {field.name === "tax" && (
                  <TaxRates
                    amount={read({ ...field, name: "amount" })}
                    onChoose={(tax) => change("tax", tax)}
                  />
                )}
                {field.name === "isForecast" && (
                  <FieldDescription className="pt-1 text-xs">
                    {t("Only a guess. It counts until its bill is there")}
                  </FieldDescription>
                )}
                {type === "automation" &&
                  field.name === "occasion" &&
                  ["on_create", "on_status"].includes(values.occasion ?? "") && (
                    <FieldDescription className="px-2 pt-1 text-xs">
                      {t("Your changes and those of your agent, no imports")}
                    </FieldDescription>
                  )}
                {type === "automation" &&
                  field.name === "recordType" &&
                  values.occasion === "click" &&
                  values.recordType && (
                    <FieldDescription className="px-2 pt-1 text-xs">
                      {t("Adds a button to every record of this type")}
                    </FieldDescription>
                  )}
                {type === "automation" && field.name === "time" && isElsewhere() && (
                  <FieldDescription className="pt-1 text-xs">
                    {t("Time in Vienna")}
                  </FieldDescription>
                )}
                {isAskingAgain(field, known) && (
                  <FieldDescription className="pt-1 text-xs">
                    {t("It will be under Today on that day")}
                  </FieldDescription>
                )}
                {isForAnybody(field, known) && (
                  <FieldDescription className="pt-1 text-xs">
                    {t("Everybody sees it under Today until somebody takes it")}
                  </FieldDescription>
                )}
                {isChecked && field.name === missing?.field && (
                  <FieldError className="pt-1">
                    {missing.field === "assigneeId"
                      ? t("Outside of the inbox, every task has somebody who does it.")
                      : t("Say why it was lost.")}
                  </FieldError>
                )}
              </div>
            </Field>
          ))}
        </FieldGroup>
        <OffersForNew
          {...offers}
          chosen={chosen}
          onChoose={(id, isChosen) => setWishes((all) => ({ ...all, [id]: isChosen }))}
        />
        {hasBody(type) && (
          // As high as there is room, so that the files are at the lower end, and a click anywhere in it begins to write.
          <div className="flex shrink-0 grow flex-col border-t pt-5 [&_.bn-container]:flex [&_.bn-container]:grow [&_.bn-container]:flex-col [&_.bn-editor]:min-h-30 [&_.bn-editor]:grow">
            {type === "automation" && (
              <h3 className="pb-3 font-medium text-sm">{t("Instructions for the agent")}</h3>
            )}
            <Suspense>
              <DraftEditor
                doc={draft}
                part={type === "meeting" ? "preparation" : "notes"}
                onFile={add}
              />
            </Suspense>
          </div>
        )}
        <DropZone onFiles={(added) => added.forEach(add)} className="mt-auto" />
        <ul aria-label={t("Files")} className="-mt-3 flex flex-col gap-1 empty:hidden">
          {files.map(({ file, url }, index) => (
            <li key={url} className="flex items-center gap-2">
              <PaperclipIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="text-muted-foreground text-xs">{describeSize(file.size)}</span>
              {inText.has(url) ? (
                <Badge variant="secondary">{t("In the text")}</Badge>
              ) : (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t("Remove {name}", { name: file.name })}
                  onClick={() => setFiles(files.toSpliced(index, 1))}
                >
                  <XIcon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <PanelFooter className="flex-row justify-end border-t py-4">
        <PanelClose render={<Button variant="outline" />}>{t("Cancel")}</PanelClose>
        <Button type="submit" disabled={isBusy}>
          {isBusy && <Spinner data-icon="inline-start" />}
          {t("Create")}
        </Button>
      </PanelFooter>
    </form>
  );
}

const taxRates = [20, 13, 10];

/** Nobody has to work out how much of an amount is tax. */
function TaxRates({ amount, onChoose }: { amount: unknown; onChoose: (tax: string) => void }) {
  if (typeof amount !== "number" || !amount) return null;
  return (
    <div className="flex flex-wrap gap-1 pt-1">
      {taxRates.map((rate) => (
        <Button
          key={rate}
          type="button"
          size="xs"
          variant="secondary"
          onClick={() => onChoose(((amount * rate) / (100 + rate) / 100).toFixed(2))}
        >
          {t("{rate}% of it", { rate })}
        </Button>
      ))}
    </div>
  );
}

/** Nobody would look for it among what waits. */
const isAskingAgain = ({ name }: AnyField, data: EntityData) =>
  name === "dueOn" && "waitingFor" in data && data.status === "waiting" && data.dueOn !== null;

/** It would be under nobody's tasks. */
const isForAnybody = ({ name }: AnyField, data: EntityData) =>
  name === "dueOn" && "waitingFor" in data && data.dueOn !== null && !data.assigneeId;

const isEmpty = (value: string | undefined) => !value?.trim();

/** Always at the top right of a list. */
export function CreateButton({
  type,
  title = newNameOf(type),
  ...dialog
}: Pick<CreateDialogProps, "type" | "preset" | "suggest" | "title" | "description" | "onCreated">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" aria-label={title} onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        {/* On a phone, the title of the page needs the room. */}
        <span className="max-sm:hidden">{title}</span>
        <span className="sm:hidden">{t("New")}</span>
      </Button>
      <CreateDialog type={type} title={title} {...dialog} open={open} onOpenChange={setOpen} />
    </>
  );
}
