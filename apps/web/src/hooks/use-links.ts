import { allRelations, type EntityType, linksOf, subjects } from "@unite/contracts";
import type { LocalEntity, SyncClient } from "@unite/sync";
import { toast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import { titleOf } from "@/lib/links";
import { useSync } from "./use-sync";

/** Another record, and what connects the two: a field over there, references, or both. */
export interface Connection {
  entity: LocalEntity;
  field?: string;
  /** Those somebody made on purpose. */
  references: string[];
  /** Whether a text names it. That ends when the text no longer does. */
  isMentioned?: boolean;
  /** Where in the transcript of the meeting, if one of the two is one. */
  at?: number | null;
}

const valueIn = ({ data }: LocalEntity, field: string) =>
  (data as unknown as Record<string, unknown>)[field];

/** By which field something of one type belongs to something of another one, if there is one. */
export const fieldBetween = (type: EntityType, whole: EntityType) =>
  allRelations.find(
    (relation) =>
      relation.type === type &&
      relation.kind !== "part" &&
      relation.to.includes(whole) &&
      // Only together with a date, or with an invoice of a certain kind.
      !["recurringId", "previousId", "finalId", "cancelsId", "layoutId"].includes(relation.field),
  )?.field;

export const canBeLinked = (type: EntityType) => (subjects as readonly EntityType[]).includes(type);

/** What is on the page of a record already, in a list of its own. */
const ownLists = new Set([
  ...subjects.map((type) => `asset:aboutId:${type}`),
  "task:projectId:project",
  "task:parentId:task",
  "document:parentId:document",
  "project:goalId:goal",
  "idea:goalId:goal",
  "feedback:companyId:company",
  "feedback:contactId:contact",
]);

/**
 * Everything around a record that it does not say itself: what belongs to it, and what it is about or comes
 * up in. For whoever reads it, there is no difference which side was written down.
 */
function connectionsOf(client: SyncClient, { id, type }: LocalEntity): Connection[] {
  const found = new Map<string, Connection>();
  for (const each of subjects) {
    const field = fieldBetween(each, type);
    if (!field || ownLists.has(`${each}:${field}:${type}`)) continue;
    for (const entity of client.list(each) as readonly LocalEntity[]) {
      if (valueIn(entity, field) === id) found.set(entity.id, { entity, field, references: [] });
    }
  }
  for (const { id: reference, data } of client.list("reference")) {
    if (data.fromId !== id && data.toId !== id) continue;
    const entity = client.get(data.fromId === id ? data.toId : data.fromId);
    if (!entity) continue;
    const known = found.get(entity.id) ?? { entity, references: [] };
    if (data.kind === "mentioned") known.isMentioned = true;
    // Two people can make the same one without knowing of each other.
    else known.references.push(reference);
    known.at ??= data.at;
    found.set(entity.id, known);
  }
  return [...found.values()];
}

/** What a record is connected with, and how to change that. */
export function useLinks(entity: LocalEntity) {
  const client = useSync();
  const { id, type } = entity;
  const own = new Set(linksOf(entity).map((each) => each.id));
  // What its own fields say is not repeated, also if the text mentions it.
  const connections = connectionsOf(client, entity).filter((each) => !own.has(each.entity.id));
  const isLinked = (other: string) =>
    other === id ||
    own.has(other) ||
    // What a text only names can still be connected for good.
    connections.some(
      ({ entity, field, references }) => entity.id === other && (field || references.length > 0),
    );

  /** For what is about something, without belonging to it. */
  function refer(other: string) {
    if (!isLinked(other)) void client.create("reference", { fromId: id, toId: other });
  }

  /** What belongs to nothing yet belongs here from now on. A meeting is only about it: there can be many. */
  function link(other: string) {
    const each = client.get(other);
    if (!each || isLinked(other)) return;
    const field = fieldBetween(each.type, type);
    // An invoice for what comes again and again is for one of its dates, which nobody has said here.
    const isForOneDate = field === "incomeId" && valueIn(entity, "rhythm");
    const isFree = field && field !== "parentId" && each.type !== "meeting" && !isForOneDate;
    if (isFree && !valueIn(each, field)) {
      void client.update(each.type, other, { [field]: id } as never);
    } else refer(other);
  }

  async function unlink({ entity: other, field, references, at = null }: Connection) {
    const set = (value: string | null) =>
      field && client.update(other.type, other.id, { [field]: value } as never);
    await Promise.all([set(null), ...references.map((each) => client.delete("reference", each))]);
    const note = toast.add({
      title: t("No longer linked to {title}", { title: titleOf(other) || t("Untitled") }),
      actionProps: {
        children: t("Undo"),
        onClick: () => {
          void set(id);
          if (references.length)
            void client.create("reference", { fromId: id, toId: other.id, at });
          toast.close(note);
        },
      },
    });
  }

  return { connections, isLinked, link, refer, unlink };
}
