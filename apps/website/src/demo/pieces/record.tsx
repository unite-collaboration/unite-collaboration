import { subjects } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { Comments } from "@/components/comments";
import { GoalContent } from "@/components/goal-content";
import { IdeaContent } from "@/components/idea-content";
import { IssuedItems } from "@/components/issued-items";
import { LineItems } from "@/components/line-items";
import { OpportunityContent } from "@/components/opportunity-content";
import { RecordFields, TitleField } from "@/components/record-fields";
import { WhatTheySaid } from "@/components/statements";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Toaster } from "@/components/ui/toast";
import { useEntity, useViewing } from "@/hooks/use-sync";
import { isInvoice } from "@/lib/finances";
import { titleOf, typeNames } from "@/lib/links";
import { closeRecord, useDemoAddress } from "../address";
import { Stage } from "../stage";

/** What somebody opened, wherever on the website they clicked it. */
export default function RecordPiece() {
  return (
    <Stage>
      <OpenRecord />
      <Toaster />
    </Stage>
  );
}

function OpenRecord() {
  const entity = useEntity(useDemoAddress().recordId);
  return (
    <Dialog open={entity !== undefined} onOpenChange={(open) => !open && closeRecord()}>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-2xl">
        {entity && <Details key={entity.id} entity={entity} />}
      </DialogContent>
    </Dialog>
  );
}

function Details({ entity }: { entity: LocalEntity }) {
  const { id, type } = entity;
  useViewing(entity);
  return (
    <>
      <DialogTitle className="sr-only">{titleOf(entity)}</DialogTitle>
      <DialogDescription>
        {typeNames[type]}. In the app, this is a page of its own, with a text, files and history.
      </DialogDescription>
      <TitleField entity={entity} />
      {type === "proposal" && <LineItems owner={entity} />}
      {isInvoice(entity) && entity.data.issued && (
        <IssuedItems invoice={entity} issued={entity.data.issued} />
      )}
      {isInvoice(entity) && !entity.data.issued && <LineItems owner={entity as LocalEntity} />}
      {type === "opportunity" && (
        <OpportunityContent opportunity={entity as LocalEntity<"opportunity">} />
      )}
      {type === "idea" && <IdeaContent entity={entity} />}
      {type === "goal" && <GoalContent goal={entity as LocalEntity<"goal">} />}
      {(type === "company" || type === "contact") && <WhatTheySaid entity={entity} />}
      <RecordFields entity={entity} />
      {(subjects as readonly string[]).includes(type) && (
        <Comments targetId={id} draft={undefined} onDraftDone={() => {}} />
      )}
    </>
  );
}
