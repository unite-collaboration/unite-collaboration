import { addDays, billingOf, totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { ArrowRightIcon, CircleAlertIcon, CircleCheckIcon, TrophyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChange } from "@/hooks/use-change";
import { useClient, useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { isOpen } from "@/lib/opportunities";
import {
  followUp,
  openTasksAbout,
  opportunityOf,
  projectAfter,
  projectFromProposal,
} from "@/lib/proposals";
import { rememberedActor } from "@/lib/session";
import { AddRecord } from "./add-record";
import { LinkButton } from "./link-button";
import { Note } from "./note";

interface ProposalProps {
  proposal: LocalEntity<"proposal">;
}

/** What comes after a proposal was sent, and after it was accepted. */
export function ProposalStep({ proposal }: ProposalProps) {
  if (proposal.data.status === "sent") return <Sent proposal={proposal} />;
  if (proposal.data.status === "accepted") return <Accepted proposal={proposal} />;
  return null;
}

/** Without a task, nobody asks when there is no answer. The tasks themselves are in the links. */
function Sent({ proposal }: ProposalProps) {
  const client = useClient();
  const today = useToday();
  useList("task");
  useList("reference");
  if (openTasksAbout(client, proposal.id).length > 0) return null;
  const me = rememberedActor()?.id ?? null;
  return (
    <Note
      icon={CircleAlertIcon}
      tone="amber"
      action={
        <AddRecord
          {...followUp(client, proposal, me, today)}
          label={t("Plan a follow-up")}
          isMain
        />
      }
    >
      {t("Sent. Nobody has planned yet when to ask for an answer.")}
    </Note>
  );
}

/** Usually, people have to be paid for it. That is a guess to begin with, and easy to change. */
const DAYS_TO_PAY = 30;

/** From here, it goes on with a project and with money. Whatever is there already is not offered again. */
function Accepted({ proposal }: ProposalProps) {
  const { id, data } = proposal;
  const client = useClient();
  const change = useChange();
  const today = useToday();
  useList("project");
  useList("opportunity");
  const items = useList("line_item").filter((each) => each.data.proposalId === id);
  const payments = useList("payment").filter((each) => each.data.proposalId === id);
  const planned = useList("recurring_payment").filter((each) => each.data.proposalId === id);

  const opportunity = opportunityOf(client, proposal);
  const project = projectAfter(client, proposal);
  const { gross, recurring } = totalOf(
    items.map((each) => each.data),
    data.discount,
  );
  const { unplanned } = billingOf(
    gross,
    payments.map((each) => each.data),
  );
  const open = recurring.filter(
    ({ rhythm, gross }) => gross > 0 && !planned.some((each) => each.data.rhythm === rhythm),
  );
  const about = {
    proposalId: id,
    companyId: data.companyId ?? opportunity?.data.companyId ?? null,
    contactId: data.contactId ?? opportunity?.data.contactId ?? null,
    projectId: project?.id ?? null,
  };
  const isWon = !opportunity || !isOpen(opportunity);
  const isDone = isWon && project && unplanned <= 0 && !open.length;

  return (
    <Note
      icon={isDone ? CircleCheckIcon : TrophyIcon}
      tone="green"
      action={
        <div className="flex flex-wrap gap-2">
          {!isWon && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void change(opportunity, { stage: "won" })}
            >
              {t("Mark the opportunity as won")}
            </Button>
          )}
          {unplanned > 0 && (
            <AddRecord
              type="payment"
              label={t("Plan the payment")}
              preset={about}
              suggest={{
                title: data.title,
                direction: "in",
                amount: (unplanned / 100).toFixed(2),
                dueOn: addDays(today, DAYS_TO_PAY),
              }}
            />
          )}
          {open.map(({ rhythm, gross }) => (
            <AddRecord
              key={rhythm}
              type="recurring_payment"
              label={t(planLabels[rhythm])}
              preset={about}
              suggest={{
                title: data.title,
                direction: "in",
                amount: (gross / 100).toFixed(2),
                rhythm,
                startsOn: today,
              }}
            />
          ))}
          {project ? (
            <LinkButton size="sm" variant="outline" href={hrefOf(project)}>
              {t("Go to the project")}
              <ArrowRightIcon data-icon="inline-end" />
            </LinkButton>
          ) : (
            <AddRecord
              {...projectFromProposal(client, proposal)}
              label={t("Start the project")}
              isMain
              onCreated={(projectId) => void client.update("proposal", id, { projectId })}
            />
          )}
        </div>
      }
    >
      {isDone
        ? t("Accepted. Everything is planned.")
        : t("Accepted. This is what usually comes next:")}
    </Note>
  );
}

const planLabels = {
  monthly: "Plan the monthly payment",
  quarterly: "Plan the quarterly payment",
  yearly: "Plan the yearly payment",
} as const;
