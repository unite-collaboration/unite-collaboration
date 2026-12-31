import { type EntityType, hasBody, isForecast } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { CheckIcon, PhoneIcon, ReceiptTextIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsOthers, useQuestion } from "@/hooks/use-automations";
import { type Draft, NOWHERE } from "@/hooks/use-comments";
import { useNoteCall } from "@/hooks/use-note-call";
import { useClient, useList } from "@/hooks/use-sync";
import { useOwnAgent } from "@/lib/agent";
import { canBePaid, isInvoice, isMovement, type Movement, markAsPaid } from "@/lib/finances";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { invoiceForIncome } from "@/lib/proposals";
import { navigate } from "@/lib/route";
import { AssetActions, AssetContent } from "./asset-content";
import { AutomationContent } from "./automation-content";
import { BillOfForecast } from "./bill-of-forecast";
import { Bills } from "./bills";
import { BodyEditor } from "./body-editor";
import { CallStatus } from "./call-status";
import { CustomerOverview } from "./customer-overview";
import { DocumentsInside } from "./documents-inside";
import { FeedbackContent } from "./feedback-content";
import { FileActions, FileContent } from "./file-content";
import { GoalContent } from "./goal-content";
import { IdeaContent } from "./idea-content";
import { InvoiceContent } from "./invoice-content";
import { LatestComment } from "./latest-comment";
import { LineItems } from "./line-items";
import { LinkButton } from "./link-button";
import { MeetingContent } from "./meeting-content";
import { OpportunityContent } from "./opportunity-content";
import { PdfButton } from "./pdf-preview";
import { ProjectGoal } from "./project-goal";
import { ProjectTasks } from "./project-tasks";
import { ProposalStep } from "./proposal-step";
import { RecordAutomations } from "./record-automations";
import { LongField, TitleField } from "./record-fields";
import { RecurringDates } from "./recurring-dates";
import { DesignContent, TemplateContent, UseTemplate } from "./release-parts";
import { StartButton } from "./start-button";
import { WhatTheySaid } from "./statements";
import { Subtasks } from "./subtasks";
import { TaskQuestion } from "./task-question";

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
      <RecordAutomations entity={entity} />
      <Content entity={entity} draft={draft} onComment={onComment} />
    </>
  );
}

/** What can be done with some types only. */
export function RecordActions({ entity }: { entity: LocalEntity }) {
  if (entity.type === "asset") return <AssetActions asset={entity as LocalEntity<"asset">} />;
  if (entity.type === "template")
    return <UseTemplate template={entity as LocalEntity<"template">} />;
  if (entity.type === "file") return <FileActions file={entity as LocalEntity<"file">} />;
  if (entity.type === "proposal") return <PdfButton entity={entity as LocalEntity<"proposal">} />;
  if (isInvoice(entity))
    return (
      <>
        <PdfButton entity={entity} isBeside={canBePaid(entity as LocalEntity)} />
        <MoneyActions entity={entity as LocalEntity as Movement} />
      </>
    );
  if (isMovement(entity)) return <MoneyActions entity={entity} />;
  if (entity.type === "automation")
    return <StartButton automation={entity as LocalEntity<"automation">} />;
  if (entity.type === "contact") return <NoteCall contact={entity as LocalEntity<"contact">} />;
  return null;
}

/** What people look at to know where things are with a customer. Elsewhere, a comment is about the text. */
const hasLatest = new Set<EntityType>(["project", "company", "contact", "opportunity"]);

/** The most important first. */
function Content({ entity, draft, onComment }: RecordContentProps) {
  const { id, type } = entity;
  const isOthers = useIsOthers(entity);
  const isQuestion = useQuestion(entity.id) !== undefined;
  const isWaiting = isMovement(entity) && isForecast(entity.data);
  if (type === "file") {
    return (
      <>
        <FileContent file={entity as LocalEntity<"file">} />
        <LongField entity={entity} name="description" />
      </>
    );
  }
  if (type === "asset") return <AssetContent asset={entity as LocalEntity<"asset">} />;
  if (type === "template") return <TemplateContent template={entity as LocalEntity<"template">} />;
  if (type === "design_system")
    return <DesignContent design={entity as LocalEntity<"design_system">} />;
  if (type === "automation") {
    const automation = entity as LocalEntity<"automation">;
    return <AutomationContent automation={automation} draft={draft} onComment={onComment} />;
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
          <LineItems owner={entity} />
        </>
      )}
      {isInvoice(entity) && <InvoiceContent invoice={entity} />}
      {isMovement(entity) && entity.data.rhythm && <RecurringDates entity={entity} />}
      {isMovement(entity) && isWaiting && !entity.data.rhythm && (
        <BillOfForecast forecast={entity} />
      )}
      {isMovement(entity) && !isWaiting && <Bills entity={entity as LocalEntity} />}
      {type === "project" && <ProjectTasks project={entity} />}
      {type === "task" && <TaskQuestion task={entity as LocalEntity<"task">} />}
      {type === "task" && <Subtasks task={entity as LocalEntity<"task">} />}
      {type === "document" && <DocumentsInside document={entity as LocalEntity<"document">} />}
      {hasBody(type) && (
        <div data-proposals={isQuestion || undefined} className="contents">
          <BodyEditor
            entity={entity}
            type={type}
            draft={draft}
            onComment={onComment}
            isReadOnly={isOthers}
          />
        </div>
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

/** What is planned can be charged with an invoice, or it simply arrives. */
function MoneyActions({ entity }: { entity: Movement }) {
  const client = useClient();
  const invoice = useList("invoice").find(
    ({ data }) => data.incomeId === entity.id && !data.incomeOn && data.status !== "cancelled",
  );
  if (invoice)
    return (
      <LinkButton size="sm" variant="outline" href={hrefOf(invoice)}>
        {t("Go to the invoice")}
      </LinkButton>
    );
  if (!canBePaid(entity as LocalEntity)) return null;
  const isIncome = entity.type === "income";
  const paid = isIncome ? t("Mark as received") : t("Mark as paid");
  const write = async () => {
    if (!isIncome) return;
    navigate(hrefOf({ type: "invoice", id: await invoiceForIncome(client, entity) }));
  };
  return (
    <>
      {isIncome && (
        <Button
          size="sm"
          variant="outline"
          className="@max-[38rem]/header:size-8 @max-[38rem]/header:p-0!"
          aria-label={t("Write invoice")}
          onClick={() => void write()}
        >
          <ReceiptTextIcon data-icon="inline-start" className="@max-[38rem]/header:mx-0" />
          <span className="@max-[38rem]/header:hidden">{t("Write invoice")}</span>
        </Button>
      )}
      <Button
        size="sm"
        aria-label={paid}
        onClick={() => void markAsPaid(client, entity as LocalEntity)}
      >
        <CheckIcon data-icon="inline-start" />
        <span className="max-sm:hidden">{paid}</span>
        {/* Large text on a small phone leaves no room for a word. */}
        <span className="@max-[13rem]/header:hidden sm:hidden">
          {isIncome ? t("Received") : t("Paid")}
        </span>
      </Button>
    </>
  );
}
