import {
  type EntityDataByType,
  type EntityType,
  hasBody,
  outlineOf,
  type TypeWithBody,
} from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, RotateCcwIcon, SearchXIcon } from "lucide-react";
import { useState } from "react";
import { Attendees } from "@/components/attendees";
import { BodyEditor } from "@/components/body-editor";
import { CallStatus } from "@/components/call-status";
import type { Draft } from "@/components/comments";
import { FileActions, FileContent } from "@/components/file-content";
import { LineItems } from "@/components/line-items";
import { LinkButton } from "@/components/link-button";
import { Nothing } from "@/components/nothing";
import { type Crumb, Page } from "@/components/page";
import { Visitors } from "@/components/presence";
import { ProjectTasks } from "@/components/project-tasks";
import { NotesField, TitleField } from "@/components/record-fields";
import { RecordMenu } from "@/components/record-menu";
import { RecordPanel } from "@/components/record-panel";
import { RecurringDates } from "@/components/recurring-dates";
import { Related } from "@/components/related";
import { Button } from "@/components/ui/button";
import { useClient, useEntity, useList, useViewing } from "@/hooks/use-sync";
import { today } from "@/hooks/use-today";
import { useOwnAgent } from "@/lib/agent";
import { hrefOf, sectionOf, titleOf, typeNames } from "@/lib/links";
import { type PlaceName, places } from "@/lib/navigation";
import { useAddress } from "@/lib/route";

/**
 * The page of any record. What it is about is on the left, and what every record has is on the right.
 */
export function RecordPage({ id, type }: { id: string; type: EntityType }) {
  const entity = useEntity(id, type);
  const list = useListCrumb(type);
  if (entity) return <Existing entity={entity} list={list} />;
  const name = typeNames[type].toLowerCase();
  return (
    <Page title="Not found" parents={[list]}>
      <Nothing
        icon={SearchXIcon}
        title={`This ${name} is not here`}
        action={
          <LinkButton variant="outline" href={list.href}>
            Back to {list.title}
          </LinkButton>
        }
      >
        It was deleted, or it has not arrived on this device yet.
      </Nothing>
    </Page>
  );
}

/** The way back to the list, the way somebody left it. */
function useListCrumb(type: EntityType): Crumb {
  const params = new URLSearchParams(useAddress().query);
  params.delete("panel");
  const section = (sectionOf(type) ?? "today") as PlaceName;
  return {
    title: places[section].title,
    href: `#/${section}${params.size ? `?${params}` : ""}`,
  };
}

function Existing({ entity, list }: { entity: LocalEntity; list: Crumb }) {
  const { id, type } = entity;
  const [draft, setDraft] = useState<Draft>();
  const parents = [list, ...useDocumentsAround(entity)];
  useViewing(entity);
  return (
    <Page
      title={titleOf(entity)}
      parents={parents}
      actions={
        <>
          {type === "file" && <FileActions file={entity as LocalEntity<"file">} />}
          {type === "task" && <FinishTask task={entity as LocalEntity<"task">} />}
          {type === "payment" && <SettlePayment payment={entity as LocalEntity<"payment">} />}
          <RecordMenu entity={entity} />
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-8 lg:flex-row lg:gap-6">
        <div className="flex min-w-0 flex-col gap-8 md:pl-12 lg:flex-1">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <TitleField entity={entity} />
              <Visitors id={id} />
            </div>
            <TaskCall entity={entity} />
          </div>
          <Content entity={entity} onComment={setDraft} />
        </div>
        <RecordPanel entity={entity} draft={draft} onDraftDone={() => setDraft(undefined)} />
      </div>
    </Page>
  );
}

/** What a record is about, the most important first. */
function Content({
  entity,
  onComment,
}: {
  entity: LocalEntity;
  onComment: (draft: Draft) => void;
}) {
  const { id, type } = entity;
  if (type === "file") {
    return (
      <>
        <FileContent file={entity as LocalEntity<"file">} />
        <NotesField entity={entity} />
      </>
    );
  }
  return (
    <>
      {type === "meeting" && <Attendees meetingId={id} />}
      {type === "proposal" && <LineItems proposalId={id} />}
      {type === "recurring_payment" && (
        <RecurringDates entity={entity as LocalEntity<"recurring_payment">} />
      )}
      {type === "project" && <ProjectTasks projectId={id} />}
      {hasBody(type) ? (
        <BodyEditor type={type as TypeWithBody} id={id} onComment={onComment} />
      ) : (
        <NotesField entity={entity} />
      )}
      <Related entity={entity} />
    </>
  );
}

/** How far an agent has got with a task that was assigned to it. */
function TaskCall({ entity: { id, request } }: { entity: LocalEntity }) {
  const ownAgent = useOwnAgent();
  if (!request) return null;
  return <CallStatus id={id} request={request} own={ownAgent?.id === request.agentId} />;
}

/** What most people come to a task for, sooner or later. */
function FinishTask({ task }: { task: LocalEntity<"task"> }) {
  const client = useClient();
  const isDone = task.data.status === "done";
  return (
    <Button
      size="sm"
      variant={isDone ? "outline" : "default"}
      onClick={() => void client.update("task", task.id, { status: isDone ? "next" : "done" })}
    >
      {isDone ? <RotateCcwIcon data-icon="inline-start" /> : <CheckIcon data-icon="inline-start" />}
      {isDone ? "Open again" : "Mark as done"}
    </Button>
  );
}

function SettlePayment({ payment: { id, data } }: { payment: LocalEntity<"payment"> }) {
  const client = useClient();
  if (data.paidOn) return null;
  return (
    <Button size="sm" onClick={() => void client.update("payment", id, { paidOn: today() })}>
      <CheckIcon data-icon="inline-start" />
      Mark as paid
    </Button>
  );
}

/** The documents a document is inside of, from the outside in. */
function useDocumentsAround({ id, type }: LocalEntity): Crumb[] {
  const documents = useList("document");
  if (type !== "document") return [];
  const outline = outlineOf(documents);
  const place = outline.findIndex(({ item }) => item.id === id);
  const around: LocalEntity<"document">[] = [];
  let depth = outline[place]?.depth ?? 0;
  for (let index = place - 1; index >= 0 && depth > 0; index--) {
    const above = outline[index];
    if (!above || above.depth >= depth) continue;
    around.unshift(above.item);
    depth = above.depth;
  }
  return around.map((item) => ({
    title: (item.data as EntityDataByType["document"]).title,
    href: hrefOf(item),
  }));
}
