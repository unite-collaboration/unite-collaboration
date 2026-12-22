import { allRelations, comparePositions, type EntityType, hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useOwnAgent } from "./agent";
import { Attachments } from "./attachments";
import { showBlock } from "./blocks";
import { BodyEditor } from "./body-editor";
import { CallStatus } from "./call-status";
import { Comments, type Draft } from "./comments";
import { Fields, LabeledField } from "./field";
import { History } from "./history";
import { hrefOf, titleOf, typeNames } from "./links";
import { Attendees, LineItems } from "./parts";
import { Visitors } from "./presence";
import { ProjectTasks } from "./project-tasks";
import { useClient, useEntity, useSync, useViewing } from "./use-sync";

/** The page of any record. A scaffold: what it is made of can be put together differently. */
export function RecordPage({ id, type }: { id: string; type: EntityType }) {
  const entity = useEntity(id, type);
  if (!entity) {
    return <p className="p-6">This record does not exist or was deleted.</p>;
  }
  return <Page entity={entity} />;
}

function Page({ entity }: { entity: LocalEntity }) {
  const { id, type } = entity;
  const [draft, setDraft] = useState<Draft>();
  const title = "title" in entity.data ? "title" : "name";
  useViewing(entity);

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <main className="mx-auto grid w-full min-w-0 max-w-3xl flex-1 content-start gap-4 p-4">
        <LabeledField entity={entity} name={title} />
        {hasBody(type) ? (
          <BodyEditor type={type} id={id} onComment={setDraft} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Fields entity={entity} without={[title]} />
          </div>
        )}
        {entity.type === "task" && entity.request && <TaskCall task={entity} />}
        {type === "proposal" && <LineItems proposalId={id} />}
        {type === "project" && <ProjectTasks projectId={id} />}
        {type === "meeting" && <Attendees meetingId={id} />}
        <Linked entity={entity} />
      </main>
      <aside
        aria-label={`About this ${typeNames[type].toLowerCase()}`}
        className="grid w-full content-start gap-4 p-4 md:w-96 md:border-l"
      >
        <div className="flex flex-wrap gap-1 empty:hidden">
          <Visitors id={id} />
        </div>
        {hasBody(type) && <Fields entity={entity} without={[title]} />}
        <About entity={entity} draft={draft} onDraftDone={() => setDraft(undefined)} />
      </aside>
    </div>
  );
}

/** How far an agent has got with a task that was assigned to it. */
function TaskCall({ task: { id, request } }: { task: LocalEntity }) {
  const ownAgent = useOwnAgent();
  if (!request) return null;
  const own = ownAgent?.id === request.agentId;
  return <CallStatus id={id} request={request} own={own} />;
}

interface AboutProps {
  entity: LocalEntity;
  draft?: Draft | undefined;
  onDraftDone?: () => void;
}

/** What every record has: files, comments and a history. */
export function About({ entity, draft, onDraftDone }: AboutProps) {
  const client = useClient();
  return (
    <>
      {entity.type !== "file" && <Attachments targetId={entity.id} />}
      <Comments
        targetId={entity.id}
        draft={draft}
        onDraftDone={onDraftDone}
        onShowPlace={showBlock}
      />
      <History entity={entity} />
      <Button
        variant="destructive"
        size="sm"
        className="justify-self-start"
        onClick={() => void client.delete(entity.type, entity.id)}
      >
        Delete {typeNames[entity.type].toLowerCase()}
      </Button>
    </>
  );
}

/** Other records that point to this one. */
function Linked({ entity: { id, type } }: { entity: LocalEntity }) {
  const client = useSync();
  // Files, comments, tasks of a project and all parts have a place of their own on the page.
  const relations = allRelations.filter(
    ({ type: other, kind, to }) => (kind === "link" || other === "document") && to.includes(type),
  );
  const groups = [...new Set(relations.map((relation) => relation.type))].map((other) => ({
    type: other,
    entities: (client.list(other) as readonly LocalEntity[]).filter(({ data }) =>
      relations.some(
        (relation) =>
          relation.type === other &&
          (data as unknown as Record<string, unknown>)[relation.field] === id,
      ),
    ),
  }));
  for (const group of groups) {
    if (group.type === "document") {
      (group.entities as LocalEntity<"document">[]).sort(comparePositions);
    }
  }
  return groups
    .filter(({ entities }) => entities.length)
    .map(({ type, entities }) => (
      <section key={type} className="text-sm">
        <h2 className="font-medium">
          {typeNames[type]} <span className="text-muted-foreground">{entities.length}</span>
        </h2>
        <ul>
          {entities.map((entity) => (
            <li key={entity.id}>
              <a href={hrefOf(entity)} className="inline-flex gap-2 py-1 hover:underline">
                {titleOf(entity)}
                <Visitors id={entity.id} />
              </a>
            </li>
          ))}
        </ul>
      </section>
    ));
}
