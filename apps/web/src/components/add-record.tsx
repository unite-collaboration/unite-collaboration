import type { EntityType } from "@unite/contracts";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { newNameOf } from "@/lib/links";
import { CreateDialog, type CreateDialogProps } from "./create-record";

interface AddRecordProps
  extends Pick<CreateDialogProps, "preset" | "sourceId" | "suggest" | "onCreated"> {
  type: EntityType;
  label?: ReactNode;
  /** Whether it is what somebody should do next. */
  isMain?: boolean;
}

/** Next to a list on the page of a record, for one more that belongs there. */
export function AddRecord({ type, label = newNameOf(type), isMain, ...form }: AddRecordProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button variant={isMain ? "default" : "outline"} size="sm" onClick={() => setIsOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        {label}
      </Button>
      {isOpen && <CreateDialog type={type} {...form} open onOpenChange={setIsOpen} />}
    </>
  );
}
