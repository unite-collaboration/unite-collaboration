import { type EntityType, hasBody } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, PhoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Draft, NOWHERE } from "@/hooks/use-comments";
import { useNoteCall } from "@/hooks/use-note-call";
import { useClient } from "@/hooks/use-sync";
import { today } from "@/hooks/use-today";
import { useOwnAgent } from "@/lib/agent";
import { t } from "@/lib/i18n";
import { BodyEditor } from "./body-editor";
import { CallStatus } from "./call-status";
import { CustomerOverview } from "./customer-overview";
import { FeedbackContent } from "./feedback-content";
import { FileActions, FileContent } from "./file-content";
import { GoalContent } from "./goal-content";
import { IdeaContent } from "./idea-content";
import { LatestComment } from "./latest-comment";
import { LineItems } from "./line-items";
import { MeetingContent } from "./meeting-content";
import { OpportunityContent } from "./opportunity-content";
import { ProjectGoal } from "./project-goal";
import { ProjectTasks } from "./project-tasks";
import { ProposalStep } from "./proposal-step";
import { LongField, TitleField } from "./record-fields";
import { RecurringDates } from "./recurring-dates";
import { WhatTheySaid } from "./statements";
import { Subtasks } from "./subtasks";

interface RecordContentProps {
  entity: LocalEntity;
  /** The place in the text somebody is writing a comment about. */
  draft?: Draft | undefined;
  onComment: (draft: Draft) => void;
}

/** What a record is about, the same on its page and in the drawer. */
export function RecordContent({ entity, draft, onComment }: RecordContentProps) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <TitleField entity={entity} />
        <TaskCall entity={entity} />
      </div>
      <Content entity={entity} draft={draft} onComment={onComment} />
    </>
  );
}

/** What can be done with some types only. */
export function RecordActions({ entity }: { entity: LocalEntity }) {
  if (entity.type === "file") return <FileActions file={entity as LocalEntity<"file">} />;
  if (entity.type === "payment")
    return <SettlePayment payment={entity as LocalEntity<"payment">} />;
  if (entity.type === "contact") return <NoteCall contact={entity as LocalEntity<"contact">} />;
  return null;
}

/** What people look at to know where things are with a customer. Elsewhere, a comment is about the text. */
const hasLatest = new Set<EntityType>(["project", "company", "contact", "opportunity"]);

/** The most important first. */
function Content({ entity, draft, onComment }: RecordContentProps) {
  const { id, type } = entity;
  if (type === "file") {
    return (
      <>
        <FileContent file={entity as LocalEntity<"file">} />
        <LongField entity={entity} name="description" />
      </>
    );
  }
  if (type === "meeting") {
    const meeting = entity as LocalEntity<"meeting">;
    return <MeetingContent entity={meeting} draft={draft} onComment={onComment} />;
  }
  return (
    <>
      {type === "project" && <ProjectGoal project={entity as LocalEntity<"project">} />}
      {hasLatest.has(type) && (
        <LatestComment targetId={id} onOpen={() => onComment({ ...NOWHERE })} />
      )}
      {type === "opportunity" && (
        <OpportunityContent opportunity={entity as LocalEntity<"opportunity">} />
      )}
      {type === "idea" && <IdeaContent entity={entity} />}
      {type === "feedback" && <FeedbackContent feedback={entity as LocalEntity<"feedback">} />}
      {type === "goal" && <GoalContent goal={entity as LocalEntity<"goal">} />}
      {(type === "company" || type === "contact") && (
        <>
          <CustomerOverview entity={entity} />
          <WhatTheySaid entity={entity} />
        </>
      )}
      {type === "proposal" && (
        <>
          <ProposalStep proposal={entity as LocalEntity<"proposal">} />
          <LineItems proposalId={id} />
        </>
      )}
      {type === "recurring_payment" && (
        <RecurringDates entity={entity as LocalEntity<"recurring_payment">} />
      )}
      {type === "project" && <ProjectTasks projectId={id} />}
      {type === "task" && <Subtasks task={entity as LocalEntity<"task">} />}
      {hasBody(type) && (
        <BodyEditor entity={entity} type={type} draft={draft} onComment={onComment} />
      )}
    </>
  );
}

/** How far an agent has got with a task that was assigned to it. */
function TaskCall({ entity: { id, request } }: { entity: LocalEntity }) {
  const ownAgent = useOwnAgent();
  if (!request) return null;
  return <CallStatus id={id} request={request} own={ownAgent?.id === request.agentId} />;
}

function NoteCall({ contact }: { contact: LocalEntity<"contact"> }) {
  const { noteCall, isBusy } = useNoteCall(contact);
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={t("Note a call")}
      disabled={isBusy}
      onClick={() => void noteCall()}
    >
      <PhoneIcon data-icon="inline-start" />
      {/* On a phone, the title of the page needs the room. */}
      <span className="max-sm:hidden">{t("Note a call")}</span>
      <span className="sm:hidden">{t("Call")}</span>
    </Button>
  );
}

function SettlePayment({ payment: { id, data } }: { payment: LocalEntity<"payment"> }) {
  const client = useClient();
  if (data.paidOn) return null;
  return (
    <Button
      size="sm"
      aria-label={t("Mark as paid")}
      onClick={() => void client.update("payment", id, { paidOn: today() })}
    >
      <CheckIcon data-icon="inline-start" />
      <span className="max-sm:hidden">{t("Mark as paid")}</span>
      <span className="sm:hidden">{t("Paid")}</span>
    </Button>
  );
}
