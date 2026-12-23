import type { Account, Proof } from "@unite/contracts";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldDescription, FieldGroup } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useAction } from "@/hooks/use-action";
import { passkeyApi, passkeysWork } from "@/lib/passkeys";
import { ActionButton, LabeledInput, Message, onSubmit } from "./form";

/**
 * Shows that this person is there, before something important changes. With a passkey, the browser asks
 * when the form is sent, so there is nothing to fill in.
 */
function ProofInput({ account }: { account: Account }) {
  const canUsePasskey = passkeysWork() && account.passkeys.length > 0;
  const [typing, setTyping] = useState(false);
  if (account.hasPassword && (typing || !canUsePasskey)) {
    return (
      <LabeledInput
        label="Your password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
      />
    );
  }
  return (
    <FieldDescription>
      You confirm this with your passkey.{" "}
      {account.hasPassword && (
        <Button type="button" variant="link" size="xs" onClick={() => setTyping(true)}>
          Use my password instead
        </Button>
      )}
    </FieldDescription>
  );
}

const proofFrom = async ({ currentPassword }: Record<string, string>): Promise<Proof> =>
  currentPassword ? { password: currentPassword } : passkeyApi.prove();

interface ProvenChangeProps {
  account: Account;
  /** On the button that opens it. */
  trigger: string;
  title: string;
  description?: string;
  /** On the button that does it. */
  label: string;
  destructive?: boolean;
  children?: ReactNode;
  /** Returns what to say afterwards, or the last step, if there is another one. */
  onConfirm: (proof: Proof, values: Record<string, string>) => Promise<string | LastStep>;
}

export interface LastStep {
  text: string;
  label: string;
  run: () => Promise<string>;
}

/** Changes how somebody gets into their account. Asks who is there first. */
export function ProvenChange({
  account,
  trigger,
  title,
  description,
  label,
  destructive,
  children,
  onConfirm,
}: ProvenChangeProps) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<LastStep>();
  const action = useAction();

  const finish = (text: string) => {
    setOpen(false);
    toast.add({ type: "success", title: text });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setLast(undefined);
      }}
    >
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="contents"
          onSubmit={onSubmit(action, async (values) => {
            if (last) {
              // Each question can be answered once, so after a mistake it starts again.
              setLast(undefined);
              return finish(await last.run());
            }
            const result = await onConfirm(await proofFrom(values), values);
            if (typeof result === "string") finish(result);
            else setLast(result);
          })}
        >
          <FieldGroup>
            {last ? (
              <FieldDescription>{last.text}</FieldDescription>
            ) : (
              <>
                {children}
                <ProofInput account={account} />
              </>
            )}
            <Message message={action.message} />
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <ActionButton
              type="submit"
              variant={destructive ? "destructive" : "default"}
              busy={action.busy}
            >
              {last?.label ?? label}
            </ActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
