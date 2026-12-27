import { describeTime, type EntityType, subjects } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { AtSignIcon, Link2Icon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { type Connection, fieldBetween, type useLinks } from "@/hooks/use-links";
import { useClient } from "@/hooks/use-sync";
import { stateOf } from "@/lib/choices";
import { type Field, fieldOf } from "@/lib/fields";
import { isInvoice, isMovement } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf, hrefOfTime, newNameOf, sectionOf, titleOf } from "@/lib/links";
import { type PlaceName, places } from "@/lib/navigation";
import { findRecords } from "@/lib/records";
import { Chip } from "./chip";
import { CreateDialog } from "./create-record";
import { PaymentFact } from "./payment-fact";
import { kindOf, RecordIcon, StateName } from "./record-badge";
import { Value } from "./value";

/** Tells records apart that are called the same, such as a meeting every morning. */
const facts: Partial<Record<EntityType, string>> = {
  meeting: "startsAt",
};

/** What goes through steps says in words where it stands. Of a meeting, the day is worth more. */
const saysState = (type: EntityType) => type !== "meeting";

const nameOf = (type: EntityType) => places[sectionOf(type) as PlaceName].title;

interface LinksProps extends ReturnType<typeof useLinks> {
  entity: LocalEntity;
}

/** What else a record has to do with, from both sides: what was talked about here, and where it came up. */
export function Links({ entity, connections, ...links }: LinksProps) {
  const groups = subjects.flatMap((type) => {
    const inside = connections.filter((each) => each.entity.type === type);
    return inside.length ? [{ type, inside: inside.toSorted(byNewest) }] : [];
  });
  return (
    <section aria-label={t("Links")} className="flex flex-col gap-5 text-sm">
      <AddLink entity={entity} {...links} />
      {groups.map(({ type, inside }) => (
        <section key={type} aria-label={nameOf(type)} className="flex flex-col gap-2">
          <h3 className="text-muted-foreground text-xs">{nameOf(type)}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {inside.map((each) => (
              <Linked key={each.entity.id} connection={each} onUnlink={links.unlink} />
            ))}
          </ul>
        </section>
      ))}
      {!groups.length && (
        <p className="text-muted-foreground">
          {t(
            "Everything this is about, and everywhere it comes up. In the text, @ links something, too.",
          )}
        </p>
      )}
    </section>
  );
}

const isMoney = (entity: LocalEntity) => isMovement(entity) || isInvoice(entity);

const Fact = ({ entity, field }: { entity: LocalEntity; field: Field | undefined }) =>
  isMoney(entity) ? (
    <PaymentFact entity={entity} />
  ) : (
    field && <Value entity={entity} field={field} />
  );

const byNewest = (a: Connection, b: Connection) => dateOf(b).localeCompare(dateOf(a));
const dateOf = ({ entity: { data, createdAt } }: Connection) =>
  ("startsAt" in data && data.startsAt) || createdAt;

interface LinkedProps {
  connection: Connection;
  onUnlink: LinksProps["unlink"];
}

function Linked({ connection, onUnlink }: LinkedProps) {
  const { entity } = connection;
  const name = titleOf(entity) || t("Untitled");
  const fact = fieldOf(entity.type, facts[entity.type] ?? "");
  const { at } = connection;
  return (
    <Chip
      record={entity.id}
      name={name}
      kind={kindOf(entity)}
      href={entity.type === "meeting" && at != null ? hrefOfTime(entity.id, at) : hrefOf(entity)}
      icon={<RecordIcon entity={entity} />}
      note={
        at != null ? (
          t("at {time}", { time: describeTime(at) })
        ) : fact || isMoney(entity) ? (
          <Fact entity={entity} field={fact} />
        ) : saysState(entity.type) && stateOf(entity) ? (
          <StateName entity={entity} />
        ) : (
          connection.isMentioned && (
            <AtSignIcon aria-label={t("Named in a text")} className="size-3" />
          )
        )
      }
      removeLabel={t("Unlink {title}", { title: name })}
      {...((connection.field || connection.references.length > 0) && {
        onRemove: () => void onUnlink(connection),
      })}
    />
  );
}

/** Of each type. More are found by typing. */
const MAX_OFFERED = 5;

/** One search for everything. It stays open, because there is rarely only one to add. */
function AddLink({ entity, isLinked, link, refer }: Omit<LinksProps, "connections" | "unlink">) {
  const client = useClient();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [creating, setCreating] = useState<{ type: EntityType; title: string }>();
  const title = text.trim();
  const found = isOpen ? findRecords(client, title, isLinked) : [];
  const between = creating && fieldBetween(creating.type, entity.type);
  // What is inside of something is made there. Here, it is only linked, as with one that is there already.
  const field = between === "parentId" ? undefined : between;

  return (
    <>
      <Popover
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (!open) setText("");
        }}
      >
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              className="w-full border-muted-foreground/40 border-dashed font-normal text-muted-foreground hover:border-ring hover:text-foreground"
            />
          }
        >
          <Link2Icon data-icon="inline-start" />
          {t("Link something")}
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label={t("Link something")}
          className="w-(--anchor-width) min-w-72 p-0"
        >
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={t("Search or make something new")}
              aria-label={t("Search or make something new")}
              value={text}
              onValueChange={setText}
            />
            <CommandList>
              <CommandEmpty>{t("Nothing found")}</CommandEmpty>
              {subjects.map((type) => {
                const offered = found.filter((each) => each.type === type).slice(0, MAX_OFFERED);
                return (
                  offered.length > 0 && (
                    <CommandGroup key={type} heading={nameOf(type)}>
                      {offered.map((each) => (
                        <Offered key={each.id} entity={each} onSelect={() => link(each.id)} />
                      ))}
                    </CommandGroup>
                  )
                );
              })}
              <CommandGroup heading={title ? t("New: “{name}”", { name: title }) : t("New")}>
                {subjects.map((type) => (
                  <CommandItem
                    key={type}
                    value={`new:${type}`}
                    onSelect={() => {
                      setCreating({ type, title });
                      setIsOpen(false);
                      setText("");
                    }}
                  >
                    <PlusIcon className="text-muted-foreground" />
                    {newNameOf(type)}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {creating && (
        <CreateDialog
          type={creating.type}
          {...(field && { preset: { [field]: entity.id } })}
          suggest={{ title: creating.title, name: creating.title, statement: creating.title }}
          open
          onCreated={(id) => {
            if (!field) refer(id);
          }}
          onOpenChange={(open) => !open && setCreating(undefined)}
        />
      )}
    </>
  );
}

function Offered({ entity, onSelect }: { entity: LocalEntity; onSelect: () => void }) {
  const fact = fieldOf(entity.type, facts[entity.type] ?? "");
  return (
    <CommandItem value={entity.id} onSelect={onSelect}>
      <RecordIcon entity={entity} />
      <span className="truncate">{titleOf(entity) || t("Untitled")}</span>
      <span className="ml-auto shrink-0 text-muted-foreground text-xs empty:hidden">
        {fact || isMoney(entity) ? (
          <Fact entity={entity} field={fact} />
        ) : (
          saysState(entity.type) && <StateName entity={entity} />
        )}
      </span>
    </CommandItem>
  );
}
