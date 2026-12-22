import type { Account, Proof } from "@unite/contracts";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { accountApi } from "./account";
import { day, nameOf } from "./devices";
import { LabeledInput, Message, onSubmit } from "./form";
import { NewPassword } from "./link-pages";
import { type PreparedPasskey, passkeyApi, passkeysWork } from "./passkeys";
import { useAction } from "./use-action";

interface AccountProps {
  account: Account;
  onChange: () => Promise<void>;
}

/**
 * Shows that this person is there, before something important changes. With a passkey, the browser asks
 * when the form is sent, so there is nothing to fill in.
 */
function ProofInput({ account, id }: { account: Account; id: string }) {
  const canUsePasskey = passkeysWork() && account.passkeys.length > 0;
  const [typing, setTyping] = useState(false);
  if (account.hasPassword && (typing || !canUsePasskey)) {
    return (
      <LabeledInput
        label="Your password"
        id={id}
        name="currentPassword"
        type="password"
        autoComplete="current-password"
      />
    );
  }
  return (
    <p className="text-muted-foreground text-xs">
      You confirm this with your passkey.{" "}
      {account.hasPassword && (
        <Button type="button" variant="link" size="xs" onClick={() => setTyping(true)}>
          Use my password instead
        </Button>
      )}
    </p>
  );
}

const proofFrom = async ({ currentPassword }: Record<string, string>): Promise<Proof> =>
  currentPassword ? { password: currentPassword } : passkeyApi.prove();

export function Passkeys({ account, onChange }: AccountProps) {
  const [removing, setRemoving] = useState<string>();
  const action = useAction();
  const isLast = account.passkeys.length === 1 && !account.hasPassword;
  return (
    <div className="grid gap-3">
      <h3 className="font-medium">Passkeys</h3>
      <ul className="grid gap-3 empty:hidden">
        {account.passkeys.map((passkey) => (
          <li key={passkey.id} className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto">
                Made with {nameOf(passkey)} on {day(passkey.createdAt)}
                <span className="block text-muted-foreground text-xs">
                  {passkey.synced ? "On all your devices with the same account" : "On one device"}
                  {passkey.lastUsedAt && `. Last used ${day(passkey.lastUsedAt)}`}
                </span>
              </span>
              {!isLast && removing !== passkey.id && (
                <Button variant="outline" size="sm" onClick={() => setRemoving(passkey.id)}>
                  Remove
                </Button>
              )}
            </div>
            {removing === passkey.id && (
              <form
                className="grid gap-3"
                onSubmit={onSubmit(action, async (values) => {
                  await passkeyApi.remove(passkey.id, await proofFrom(values));
                  setRemoving(undefined);
                  await onChange();
                  return "Removed. If a device was lost, also sign it out below.";
                })}
              >
                <ProofInput account={account} id="proof-for-removal" />
                <div className="flex gap-2">
                  <Button type="submit" variant="destructive" size="sm" disabled={action.busy}>
                    Remove this passkey
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRemoving(undefined)}
                  >
                    Keep it
                  </Button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
      <Message message={action.message} />
      {passkeysWork() ? (
        <AddPasskey account={account} onChange={onChange} />
      ) : (
        <p>This browser cannot make passkeys at this address.</p>
      )}
    </div>
  );
}

function AddPasskey({ account, onChange }: AccountProps) {
  const [open, setOpen] = useState(false);
  const [prepared, setPrepared] = useState<PreparedPasskey>();
  const action = useAction();
  if (!open) {
    return (
      <div className="grid gap-3">
        <Message message={action.message} />
        <Button variant="outline" className="justify-self-start" onClick={() => setOpen(true)}>
          Add a passkey
        </Button>
      </div>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={onSubmit(action, async (values) => {
        if (!prepared) return setPrepared(await passkeyApi.prepare(await proofFrom(values)));
        // Each question can be answered once, so after a mistake it starts again.
        setPrepared(undefined);
        await passkeyApi.add(prepared);
        setOpen(false);
        await onChange();
        return "Added. You can sign in with it from now on.";
      })}
    >
      {prepared ? (
        <p>Thank you. Now your browser asks where to keep the new passkey.</p>
      ) : (
        <ProofInput account={account} id="proof-for-passkey" />
      )}
      <Message message={action.message} />
      <Button type="submit" disabled={action.busy} className="justify-self-start">
        {prepared ? "Make the passkey" : "Continue"}
      </Button>
    </form>
  );
}

export function Password({ account, onChange }: AccountProps) {
  const action = useAction();
  const removal = useAction();
  return (
    <details>
      <summary className="cursor-pointer">
        {account.hasPassword ? "Change or remove your password" : "Add a password"}
      </summary>
      <form
        className="mt-3 grid gap-3"
        onSubmit={onSubmit(action, async ({ newPassword = "", ...values }) => {
          await accountApi.changePassword(await proofFrom(values), newPassword);
          return "Almost done: confirm it with the link in the email we have just sent you.";
        })}
      >
        <ProofInput account={account} id="proof-for-password" />
        <NewPassword label="New password" />
        <Message message={action.message} />
        <Button type="submit" disabled={action.busy} className="justify-self-start">
          {account.hasPassword ? "Change password" : "Add password"}
        </Button>
      </form>
      {account.hasPassword && account.passkeys.length > 0 && (
        <form
          className="mt-6 grid gap-3"
          onSubmit={onSubmit(removal, async (values) => {
            await accountApi.removePassword(await proofFrom(values));
            await onChange();
          })}
        >
          <p>You have a passkey, so you do not need a password.</p>
          <ProofInput account={account} id="proof-for-no-password" />
          <Message message={removal.message} />
          <Button
            type="submit"
            variant="outline"
            disabled={removal.busy}
            className="justify-self-start"
          >
            Remove password
          </Button>
        </form>
      )}
    </details>
  );
}

export function ChangeEmail({ account, onChange }: AccountProps) {
  const action = useAction();
  return (
    <details>
      <summary className="cursor-pointer">Email address: {account.email}</summary>
      {account.pendingEmail ? (
        <div className="mt-3 grid gap-3">
          <p>
            Waiting for you to confirm {account.pendingEmail}. The link is in an email to that
            address.
          </p>
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={action.busy}
            onClick={() => action.run(() => accountApi.cancelEmail().then(onChange))}
          >
            Keep the old address
          </Button>
        </div>
      ) : (
        <form
          className="mt-3 grid gap-3"
          onSubmit={onSubmit(action, async ({ email = "", ...values }) => {
            await accountApi.changeEmail(await proofFrom(values), email);
            await onChange();
          })}
        >
          <LabeledInput label="New email address" name="email" type="email" autoComplete="email" />
          <ProofInput account={account} id="proof-for-email" />
          <Button type="submit" disabled={action.busy} className="justify-self-start">
            Send a link to the new address
          </Button>
        </form>
      )}
      <Message message={action.message} />
    </details>
  );
}
