import { FileSearchIcon, ScanTextIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { today } from "@/hooks/use-today";
import { useOwnAgent } from "@/lib/agent";
import { t } from "@/lib/i18n";
import { CreateDialog } from "./create-record";

/**
 * What the agent does with files here: it is an ordinary task for one's own agent, with the files attached. How it is done is
 * in the instructions that agents get from the server.
 */
const errands = {
  statement: {
    icon: FileSearchIcon,
    label: t("Match bank statement"),
    title: t("Match the bank statement with invoices and expenses"),
    description: t("CAMT, MT940 or CSV. Your agent marks what is paid. The rest becomes a task."),
  },
  receipts: {
    icon: ScanTextIcon,
    label: t("Read bills"),
    title: t("Enter these bills as expenses"),
    description: t("Attach bills as PDF or photo. Your agent makes an expense of each."),
  },
} as const;

/** Only for those who have connected their agent. */
export function AskAgent({ about }: { about: keyof typeof errands }) {
  const [isOpen, setIsOpen] = useState(false);
  const agent = useOwnAgent();
  if (!agent) return null;
  const { icon: Icon, label, title, description } = errands[about];
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="max-sm:size-8 max-sm:p-0!"
        aria-label={label}
        onClick={() => setIsOpen(true)}
      >
        <Icon data-icon="inline-start" className="max-sm:mx-0" />
        <span className="max-sm:hidden">{label}</span>
      </Button>
      <CreateDialog
        type="task"
        title={label}
        description={description}
        preset={{ assigneeId: agent.id, status: "next", dueOn: today() }}
        suggest={{ title, status: "next", assigneeId: agent.id }}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  );
}
