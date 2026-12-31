import {
  type Actor,
  addDays,
  automationsFor,
  automationTypes,
  canAssignTo,
  displayName,
  type EntityType,
  inWords,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  BanIcon,
  CalendarClockIcon,
  CheckIcon,
  CircleDotIcon,
  CopyIcon,
  CopyPlusIcon,
  DownloadIcon,
  FolderInputIcon,
  HistoryIcon,
  LinkIcon,
  ListPlusIcon,
  LockIcon,
  type LucideIcon,
  PanelRightOpenIcon,
  PanelTopOpenIcon,
  PlayIcon,
  PlusIcon,
  ShareIcon,
  SparklesIcon,
  SquareArrowOutUpRightIcon,
  StarIcon,
  StarOffIcon,
  Trash2Icon,
  Undo2Icon,
  UserIcon,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useOwnAgent } from "@/lib/agent";
import { canOpenWindows, isInApp } from "@/lib/app";
import { canBeFinal, duplicateAsset, finalize, markAsDraft, savePdf } from "@/lib/asset-deeds";
import { type Asset, canHaveAssets } from "@/lib/assets";
import { belongsToOther, isMine } from "@/lib/automations";
import { copyTasks } from "@/lib/copy-tasks";
import { describeDay, type Field, fieldOf, nameOfOption } from "@/lib/fields";
import { canBeCancelled, canBePaid, type Invoice, isInvoice, markAsPaid } from "@/lib/finances";
import { language, t } from "@/lib/i18n";
import { hrefOf, nameWithin, newNameOf, sectionOf, titleOf } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { isPageOf, navigate, openBeside } from "@/lib/route";
import { canStartAlone } from "@/lib/schedule";
import { rememberedActor } from "@/lib/session";
import { useStart } from "./use-automations";
import { useChange } from "./use-change";
import { useStars } from "./use-favorites";
import { useIsPhone } from "./use-mobile";
import { useRemove } from "./use-remove";
import { useClient } from "./use-sync";
import { now, today } from "./use-today";

export interface Choosable {
  id: string;
  label: string;
  /** Shown like an option of this field. */
  option?: string;
  actor?: Actor;
}

export interface RecordAction {
  id: string;
  label: string;
  icon: LucideIcon;
  isDestructive?: boolean;
  run?: () => unknown;
  /** Instead of `run`: one of several values. */
  choose?: {
    field: Field;
    current: string;
    options: Choosable[];
    run: (id: string) => unknown;
    /** Leads to any other value. */
    more?: { label: string; run: () => unknown };
  };
}

/** The fields worth changing without opening a record. */
const quick: Partial<Record<EntityType, string[]>> = {
  task: ["status", "assigneeId", "dueOn"],
  project: ["status", "ownerId", "dueOn"],
  opportunity: ["stage", "ownerId", "closesOn"],
  proposal: ["status", "validUntil"],
  meeting: ["status", "type"],
  company: ["kind"],
  goal: ["status", "ownerId"],
  idea: ["status"],
};

/** What can be added to a record from outside, and by which field it belongs to it. Without one, it came out of it. */
const additions: Partial<Record<EntityType, { type: EntityType; field?: string }[]>> = {
  project: [{ type: "task", field: "projectId" }],
  task: [{ type: "task", field: "parentId" }],
  document: [{ type: "document", field: "parentId" }],
  company: [
    { type: "contact", field: "companyId" },
    { type: "opportunity", field: "companyId" },
  ],
  opportunity: [
    { type: "proposal", field: "opportunityId" },
    { type: "task", field: "aboutId" },
  ],
  contact: [{ type: "task", field: "aboutId" }],
  // What comes out of a meeting can be about something else, so it only says where it is from.
  meeting: [{ type: "task" }],
  goal: [{ type: "project", field: "goalId" }],
  idea: [{ type: "task" }, { type: "project" }],
  feedback: [{ type: "idea" }],
  proposal: [{ type: "task", field: "aboutId" }],
};

const isTask = (entity: LocalEntity): entity is LocalEntity<"task"> => entity.type === "task";

export interface NewRecord {
  type: EntityType;
  preset?: Record<string, unknown>;
  /** The record it comes out of. */
  sourceId?: string;
}

const icons: Partial<Record<Field["kind"], LucideIcon>> = {
  choice: CircleDotIcon,
  actor: UserIcon,
  day: CalendarClockIcon,
};

/**
 * What can be done with a record, in groups. The menu on its page and the one that opens with a right click
 * offer the same. `onNew` opens the drawer for something that belongs to it, `onHistory` that with its
 * earlier versions, `onAsk` asks for any day or another record, `onCancel` whether an invoice should really be taken back,
 * and `onCopyInto` from which other project tasks should be copied into this one.
 */
export function useRecordActions(
  onNew: (record: NewRecord) => void,
  onHistory: (entity: LocalEntity) => void,
  onAsk: (value: { entity: LocalEntity; field: Field }) => void,
  onCancel: (invoice: Invoice) => void,
  onCopyInto: (project: LocalEntity) => void,
) {
  const client = useClient();
  const remove = useRemove();
  const saveChange = useChange();
  const isPhone = useIsPhone();
  const start = useStart();
  const agent = useOwnAgent();
  const { hasStar, toggle: toggleStar } = useStars();

  const optionsOf = (field: Field, current: string): Choosable[] => {
    const none = field.required ? [] : [{ id: "", label: t("None") }];
    if (field.kind === "choice") {
      return field.options.map((option) => ({ id: option, label: nameOfOption(option), option }));
    }
    if (field.kind === "actor") {
      const me = rememberedActor();
      const people = client.actors.filter(
        (actor) =>
          !actor.disabled && (field.name !== "assigneeId" || (!!me && canAssignTo(actor, me))),
      );
      return [
        ...people.map((actor) => ({
          id: actor.id,
          label: displayName(actor, client.actors, language),
          actor,
        })),
        ...none,
      ];
    }
    const now = today();
    const days = [now, addDays(now, 1), addDays(now, 7)];
    if (current && !days.includes(current)) days.unshift(current);
    const labels = new Map([[addDays(now, 7), t("In a week")]]);
    return [
      ...days.map((day) => ({ id: day, label: labels.get(day) ?? describeDay(day, now) })),
      ...none,
    ];
  };

  const change = (entity: LocalEntity, name: string): RecordAction[] => {
    const { type, id, data } = entity;
    const field = fieldOf(type, name);
    if (!field) return [];
    const current = String((data as unknown as Record<string, unknown>)[name] ?? "");
    return [
      {
        id: name,
        label: field.label,
        icon: icons[field.kind] ?? CircleDotIcon,
        choose: {
          field,
          current,
          options: optionsOf(field, current),
          run: (value) => saveChange({ id, type }, { [name]: value || null }),
          ...(field.kind === "day" && {
            more: { label: t("Another day…"), run: () => onAsk({ entity, field }) },
          }),
        },
      },
    ];
  };

  const copy = async (text: string, note: string) => {
    await navigator.clipboard.writeText(text);
    toast.add({ title: note });
  };

  const duplicate = async (task: LocalEntity<"task">) => {
    const [made] = await copyTasks(client, [task], { days: 0 });
    if (!made) return;
    const note = toast.add({
      type: "success",
      title: t("“{title}” was duplicated", { title: titleOf(task) }),
      actionProps: {
        children: t("Show"),
        onClick: () => {
          navigate(hrefOf({ type: "task", id: made }));
          toast.close(note);
        },
      },
    });
  };

  /** `isOpen` leaves out what makes no sense on the page of the record itself. */
  return (entity: LocalEntity, isOpen = false): RecordAction[][] => {
    const { id, type } = entity;
    const title = titleOf(entity);
    const isText = type === "message" || type === "comment";
    const own = entity.createdBy === rememberedActor()?.id;
    const canHave = agent && (automationTypes as readonly string[]).includes(type);
    const offers = canHave
      ? automationsFor(client.list("automation"), entity, now(), (each) =>
          isMine(client.actors, each),
        )
      : [];
    const removal: RecordAction = {
      id: "delete",
      label: t("Delete {name}", { name: nameWithin(type) }),
      icon: Trash2Icon,
      isDestructive: true,
      run: async () => {
        // Its page would be empty.
        if (isPageOf(id)) navigate(`/${sectionOf(type) ?? "today"}`);
        await remove(entity, isText ? t("Deleted") : t("“{title}” is in the trash", { title }));
      },
    };
    if (isText) {
      const text = inWords((entity.data as { body: string }).body);
      return [
        text
          ? [
              {
                id: "copy",
                label: t("Copy text"),
                icon: CopyIcon,
                run: () => copy(text, t("Text copied")),
              },
            ]
          : [],
        own ? [removal] : [],
      ];
    }
    const href = hrefOf(entity);
    const isUnpaid = canBePaid(entity);
    const inside = fieldOf(type, "parentId");
    return [
      isOpen
        ? []
        : [
            {
              id: "open",
              label: t("Open page"),
              icon: PanelTopOpenIcon,
              run: () => {
                navigate(href);
              },
            },
            // On a phone, there is no side.
            ...(type !== "conversation" && !isPhone
              ? [
                  {
                    id: "beside",
                    label: t("Open at the side"),
                    icon: PanelRightOpenIcon,
                    run: () => openBeside(id),
                  },
                ]
              : []),
          ],
      [
        // One that is for files needs one: that is asked for on its page.
        ...("recordType" in entity.data &&
        entity.data.recordType !== "file" &&
        canStartAlone(entity.data)
          ? [{ id: "start", label: t("Start"), icon: PlayIcon, run: () => start(id) }]
          : []),
        ...offers.map((automation) => ({
          id: `start-${automation.id}`,
          label: titleOf(automation),
          icon: SparklesIcon,
          run: () => start(automation.id, id),
        })),
        ...(quick[type] ?? []).flatMap((name) => change(entity, name)),
        ...(isUnpaid
          ? [
              {
                id: "paid",
                label: t("Mark as paid"),
                icon: CheckIcon,
                run: () => markAsPaid(client, entity),
              },
            ]
          : []),
      ],
      type === "asset"
        ? [
            {
              id: "pdf",
              label: t("Download PDF"),
              icon: DownloadIcon,
              run: () => savePdf(client, entity as Asset),
            },
            ...(canBeFinal(client, entity as Asset)
              ? [
                  {
                    id: "final",
                    label: t("Finalize"),
                    icon: LockIcon,
                    run: () => void finalize(client, entity as Asset),
                  },
                ]
              : []),
          ]
        : [],
      // There is only one level of subtasks.
      [
        ...("assigneeId" in entity.data && entity.data.parentId ? [] : (additions[type] ?? [])),
        ...(canHaveAssets(type) ? [{ type: "asset", field: "aboutId" } as const] : []),
      ].map((addition: { type: EntityType; field?: string }) => ({
        id: `new-${addition.type}`,
        label:
          addition.type === "task" && type === "task" ? t("New subtask") : newNameOf(addition.type),
        icon: typeIcons[addition.type] ?? PlusIcon,
        run: () =>
          onNew({
            type: addition.type,
            ...(addition.field ? { preset: { [addition.field]: id } } : { sourceId: id }),
          }),
      })),
      [
        ...(canHave
          ? [
              {
                id: "automate",
                label: newNameOf("automation"),
                icon: typeIcons.automation ?? PlusIcon,
                run: () => onNew({ type: "automation", preset: { recordType: type } }),
              },
            ]
          : []),
        ...(type === "project"
          ? [
              {
                id: "copy-into",
                label: t("Copy tasks from…"),
                icon: ListPlusIcon,
                run: () => onCopyInto(entity),
              },
            ]
          : []),
        ...(type === "document"
          ? [
              ...(inside
                ? [
                    {
                      id: "move",
                      label: t("Move…"),
                      icon: FolderInputIcon,
                      run: () => onAsk({ entity, field: inside }),
                    },
                  ]
                : []),
              {
                id: "star",
                label: hasStar(entity) ? t("Remove from favorites") : t("Add to favorites"),
                icon: hasStar(entity) ? StarOffIcon : StarIcon,
                run: () => toggleStar(entity),
              },
            ]
          : []),
        ...(isTask(entity)
          ? [
              {
                id: "duplicate",
                label: t("Duplicate"),
                icon: CopyPlusIcon,
                run: () => duplicate(entity),
              },
            ]
          : []),
        ...(type === "asset" && (entity as Asset).data.templateId
          ? [
              {
                id: "duplicate",
                label: t("Duplicate"),
                icon: CopyPlusIcon,
                run: () => void duplicateAsset(client, entity as Asset),
              },
            ]
          : []),
        ...(type === "asset" && (entity as Asset).data.status === "final"
          ? [
              {
                id: "draft",
                label: t("Back to draft"),
                icon: Undo2Icon,
                run: () => markAsDraft(client, entity as Asset),
              },
            ]
          : []),
        ...(type !== "conversation"
          ? [
              {
                id: "history",
                label: t("History"),
                icon: HistoryIcon,
                run: () => onHistory(entity),
              },
            ]
          : []),
        ...(!isPhone && canOpenWindows()
          ? [
              {
                id: "window",
                label: isInApp() ? t("Open in new window") : t("Open in new tab"),
                icon: SquareArrowOutUpRightIcon,
                run: () => void window.open(new URL(href, location.href), "_blank", "noopener"),
              },
            ]
          : []),
        ...("share" in navigator
          ? [
              {
                id: "share",
                label: t("Share…"),
                icon: ShareIcon,
                // Whoever changes their mind has done nothing wrong.
                run: () =>
                  navigator
                    .share({ title, url: new URL(href, location.href).href })
                    .catch(() => {}),
              },
            ]
          : []),
        {
          id: "link",
          label: t("Copy link"),
          icon: LinkIcon,
          run: () => copy(new URL(href, location.href).href, t("Link copied")),
        },
      ],
      canBeCancelled(entity)
        ? [
            {
              id: "cancel",
              label: t("Cancel invoice"),
              icon: BanIcon,
              isDestructive: true,
              run: () => onCancel(entity),
            },
          ]
        : (isInvoice(entity) && entity.data.status !== "draft") ||
            belongsToOther(client.actors, entity)
          ? []
          : [removal],
    ];
  };
}
