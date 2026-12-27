import { totalOf } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  FilePenLineIcon,
  PlusIcon,
  SendIcon,
  TrophyIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBilling } from "@/hooks/use-billing";
import { useChange } from "@/hooks/use-change";
import { useMoney } from "@/hooks/use-settings";
import { useClient, useList } from "@/hooks/use-sync";
import { useToday } from "@/hooks/use-today";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { isOpen } from "@/lib/opportunities";
import {
  advanceForProposal,
  billedTo,
  bringPayments,
  followUp,
  invoiceForProposal,
  openTasksAbout,
  opportunityOf,
  projectAfter,
  projectFromProposal,
} from "@/lib/proposals";
import { navigate } from "@/lib/route";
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
  if (proposal.data.status === "revised") return <Revised proposal={proposal} />;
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

/** The customer still has the version before. The server keeps this one as soon as it was sent. */
function Revised({ proposal }: ProposalProps) {
  const change = useChange();
  return (
    <Note
      icon={FilePenLineIcon}
      tone="amber"
      action={
        <Button size="sm" onClick={() => void change(proposal, { status: "sent" })}>
          <SendIcon data-icon="inline-start" />
          {t("Sent again")}
        </Button>
      }
    >
      {t("Changed since it was sent. This is version {n}.", { n: proposal.data.version })}
    </Note>
  );
}

/** From here, it goes on with a project and with money. Whatever is there already is not offered again. */
function Accepted({ proposal }: ProposalProps) {
  const { id, data } = proposal;
  const client = useClient();
  const change = useChange();
  const money = useMoney();
  const today = useToday();
  for (const each of ["project", "opportunity", "task", "reference"] as const) useList(each);
  const items = useList("line_item").filter((each) => each.data.proposalId === id);
  const planned = useList("income").filter((each) => each.data.proposalId === id);
  const invoices = useList("invoice").filter((each) => each.data.proposalId === id);

  const opportunity = opportunityOf(client, proposal);
  const project = projectAfter(client, proposal);
  const { net, gross, recurring } = totalOf(
    items.map((each) => each.data),
    data.discount,
  );
  const { unplanned } = useBilling(id, gross);
  const open = recurring.filter(
    ({ rhythm, gross }) => gross > 0 && !planned.some((each) => each.data.rhythm === rhythm),
  );
  const about = billedTo(client, proposal);
  const show = (invoiceId: string) => navigate(hrefOf({ type: "invoice", id: invoiceId }));
  const isWon = !opportunity || !isOpen(opportunity);
  const isDone = isWon && project && unplanned <= 0 && !open.length;
  const expected = opportunity?.data.amount;
  /** With or without tax, both are right. What comes again and again is not in it. */
  const isOutdated = opportunity && gross > 0 && expected !== gross && expected !== net;
  const round = (cents: number) => money(cents, cents % 100 ? 2 : 0);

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
          {isOutdated && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void client.update("opportunity", opportunity.id, { amount: gross })}
            >
              {t("Set the opportunity to {amount}", { amount: round(gross) })}
            </Button>
          )}
          {open.map(({ rhythm, gross, tax }) => (
            <AddRecord
              key={rhythm}
              type="income"
              label={t(planLabels[rhythm])}
              preset={about}
              suggest={{
                title: data.title,
                amount: (gross / 100).toFixed(2),
                tax: (tax / 100).toFixed(2),
                rhythm,
                dueOn: today,
              }}
            />
          ))}
          {unplanned > 0 && (
            <>
              {!invoices.length && (
                <AdvanceMenu
                  onChoose={(percent) =>
                    void advanceForProposal(client, proposal, percent).then(show)
                  }
                />
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => void invoiceForProposal(client, proposal).then(show)}
              >
                <PlusIcon data-icon="inline-start" />
                {t("Write invoice")}
              </Button>
            </>
          )}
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
              onCreated={(projectId) => {
                void client.update("proposal", id, { projectId });
                bringPayments(client, projectId);
              }}
            />
          )}
        </div>
      }
    >
      {isDone
        ? describeDone(invoices.length + planned.length)
        : t("Accepted. This is what usually comes next:")}
      {isOutdated && expected
        ? ` ${t("The opportunity still says {amount}.", { amount: round(expected) })}`
        : null}
    </Note>
  );
}

/** Only what is really there. That somebody has to send an invoice is another matter. */
const describeDone = (planned: number) =>
  planned > 0
    ? t("Accepted. Everything is set up and planned.")
    : t("Accepted. The project is set up.");

/** The parts that are usual. Any other can be typed in the invoice. */
const usualAdvances = [30, 50];

function AdvanceMenu({ onChoose }: { onChoose: (percent: number) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>
        {t("Charge in advance")}
        <ChevronDownIcon data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {usualAdvances.map((percent) => (
          <DropdownMenuItem key={percent} onClick={() => onChoose(percent)}>
            {t("{percent}% of it", { percent })}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const planLabels = {
  monthly: "Plan the monthly payment",
  quarterly: "Plan the quarterly payment",
  yearly: "Plan the yearly payment",
} as const;
