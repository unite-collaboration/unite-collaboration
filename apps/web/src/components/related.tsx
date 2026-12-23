import {
  allRelations,
  comparePositions,
  type EntityType,
  type NamedRelation,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import { useSync } from "@/hooks/use-sync";
import { fieldOf } from "@/lib/fields";
import { hrefOf, titleOf, typeNames } from "@/lib/links";
import { typeIcons } from "@/lib/navigation";
import { CreateDialog } from "./create-record";
import { Visitors } from "./presence";
import { Section } from "./section";
import { Value } from "./value";

/** The one thing worth knowing about a record that belongs to another one. */
const facts: Partial<Record<EntityType, string>> = {
  task: "status",
  project: "status",
  meeting: "startsAt",
  opportunity: "stage",
  proposal: "status",
  contact: "role",
  payment: "amount",
  recurring_payment: "amount",
};

/** Types with a page of their own. The others are shown as a part of something. */
const isRecord = ({ type }: NamedRelation) =>
  type in typeIcons && !["file", "comment"].includes(type);

/** Which records can point to one of this type. Tasks of a project have a list of their own. */
const relationsTo = (type: EntityType) =>
  allRelations.filter(
    (relation) =>
      relation.to.includes(type) &&
      isRecord(relation) &&
      relation.type !== "message" &&
      !(relation.type === "task" && type === "project"),
  );

/** Everything that belongs to a record, and a way to add more. */
export function Related({ entity: { id, type } }: { entity: LocalEntity }) {
  const client = useSync();
  const [adding, setAdding] = useState<NamedRelation>();
  const relations = relationsTo(type);
  if (!relations.length) return null;

  const found = relations.flatMap((relation) => {
    const all = client.list(relation.type) as readonly LocalEntity[];
    const own = all.filter(
      ({ data }) => (data as unknown as Record<string, unknown>)[relation.field] === id,
    );
    if (relation.type !== "document") return own;
    return (own as LocalEntity<"document">[]).toSorted(comparePositions) as LocalEntity[];
  });

  return (
    <Section
      title={type === "document" ? "Inside and related" : "Related"}
      note={found.length || undefined}
      action={
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
            <PlusIcon data-icon="inline-start" />
            Add
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuGroup>
              {relations.map((relation) => {
                const Icon = typeIcons[relation.type];
                return (
                  <DropdownMenuItem
                    key={`${relation.type} ${relation.field}`}
                    onClick={() => setAdding(relation)}
                  >
                    {Icon && <Icon />}
                    {typeNames[relation.type]}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      {found.length === 0 && <p className="text-muted-foreground">Nothing belongs to this yet.</p>}
      <ul className="flex flex-col gap-1 empty:hidden">
        {found.map((each) => (
          <li key={each.id}>
            <RelatedItem entity={each} />
          </li>
        ))}
      </ul>
      {adding && (
        <CreateDialog
          type={adding.type}
          preset={{ [adding.field]: id }}
          open
          onOpenChange={(open) => !open && setAdding(undefined)}
        />
      )}
    </Section>
  );
}

function RelatedItem({ entity }: { entity: LocalEntity }) {
  const Icon = typeIcons[entity.type];
  const fact = fieldOf(entity.type, facts[entity.type] ?? "");
  return (
    <Item size="xs" className="-mx-3 w-auto" render={<a href={hrefOf(entity)} />}>
      <ItemMedia variant="icon" className="text-muted-foreground">
        {Icon && <Icon aria-hidden="true" />}
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>
          {titleOf(entity)}
          <span className="font-normal text-muted-foreground">{typeNames[entity.type]}</span>
        </ItemTitle>
      </ItemContent>
      <ItemActions className="text-muted-foreground">
        <Visitors id={entity.id} />
        {fact && <Value entity={entity} field={fact} />}
      </ItemActions>
    </Item>
  );
}
