import type { Account } from "@unite/contracts";
import { KeyRoundIcon, MailIcon, RectangleEllipsisIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { useAction } from "@/hooks/use-action";
import { accountApi } from "@/lib/account";
import { day, nameOf } from "@/lib/devices";
import { passkeyApi, passkeysWork } from "@/lib/passkeys";
import { ActionButton, LabeledInput, Message } from "./form";
import { NewPassword } from "./new-password";
import { ProvenChange } from "./proof";
import { SettingsCard } from "./settings-card";

interface WaysInProps {
  account: Account;
  onChange: () => Promise<void>;
}

/** Everything somebody can sign in with. Nobody can lose the last one. */
export function WaysIn({ account, onChange }: WaysInProps) {
  const { passkeys, hasPassword } = account;
  const canLoseOne = passkeys.length > 1 || hasPassword;
  return (
    <SettingsCard
      title="How you sign in"
      description="A passkey is easiest and safest: your face, your finger or the PIN of your device is enough."
      action={passkeysWork() && <AddPasskey account={account} onChange={onChange} />}
    >
      <ItemGroup>
        <Email account={account} onChange={onChange} />
        {passkeys.map((passkey) => (
          <WayIn
            key={passkey.id}
            icon={<KeyRoundIcon />}
            title={`Passkey made with ${nameOf(passkey)}`}
            description={[
              passkey.synced ? "On all your devices with the same account" : "On one device",
              passkey.lastUsedAt
                ? `last used ${day(passkey.lastUsedAt)}`
                : `made ${day(passkey.createdAt)}`,
            ].join(", ")}
          >
            {canLoseOne && (
              <ProvenChange
                account={account}
                trigger="Remove"
                title="Remove this passkey?"
                description={`Made with ${nameOf(passkey)} on ${day(passkey.createdAt)}. You can no longer sign in with it.`}
                label="Remove"
                destructive
                onConfirm={async (proof) => {
                  await passkeyApi.remove(passkey.id, proof);
                  await onChange();
                  return "Removed. If a device was lost, also sign it out under Devices.";
                }}
              />
            )}
          </WayIn>
        ))}
        <WayIn
          icon={<RectangleEllipsisIcon />}
          title="Password"
          description={hasPassword ? "Works everywhere" : "You have none"}
        >
          {hasPassword && passkeys.length > 0 && (
            <ProvenChange
              account={account}
              trigger="Remove"
              title="Remove your password?"
              description="You have a passkey, so you do not need a password."
              label="Remove"
              destructive
              onConfirm={async (proof) => {
                await accountApi.removePassword(proof);
                await onChange();
                return "Your password is removed.";
              }}
            />
          )}
          <ProvenChange
            account={account}
            trigger={hasPassword ? "Change" : "Add"}
            title={hasPassword ? "Change your password" : "Add a password"}
            label="Continue"
            onConfirm={async (proof, { newPassword = "" }) => {
              await accountApi.changePassword(proof, newPassword);
              return "Almost done: confirm it with the link in the email we have just sent you.";
            }}
          >
            <NewPassword label="New password" />
          </ProvenChange>
        </WayIn>
      </ItemGroup>
      {!passkeysWork() && (
        <p className="text-muted-foreground">This browser cannot make passkeys at this address.</p>
      )}
    </SettingsCard>
  );
}

const AddPasskey = ({ account, onChange }: WaysInProps) => (
  <ProvenChange
    account={account}
    trigger="Add a passkey"
    title="Add a passkey"
    description="For example for another device, or on a security key."
    label="Continue"
    onConfirm={async (proof) => {
      const prepared = await passkeyApi.prepare(proof);
      return {
        text: "Thank you. Now your browser asks where to keep the new passkey.",
        label: "Make the passkey",
        run: async () => {
          await passkeyApi.add(prepared);
          await onChange();
          return "Added. You can sign in with it from now on.";
        },
      };
    }}
  />
);

function Email({ account, onChange }: WaysInProps) {
  const action = useAction();
  return (
    <>
      <WayIn
        icon={<MailIcon />}
        title={account.email}
        description={
          account.pendingEmail
            ? `Waiting for you to confirm ${account.pendingEmail} with the link in the email to that address`
            : "Your email address"
        }
      >
        {account.pendingEmail ? (
          <ActionButton
            variant="outline"
            size="sm"
            busy={action.busy}
            onClick={() => action.run(() => accountApi.cancelEmail().then(onChange))}
          >
            Keep the old one
          </ActionButton>
        ) : (
          <ProvenChange
            account={account}
            trigger="Change"
            title="Change your email address"
            description="It changes as soon as you open the link we send to the new one."
            label="Send me a link"
            onConfirm={async (proof, { email = "" }) => {
              await accountApi.changeEmail(proof, email);
              await onChange();
              return `An email to ${email} is on its way.`;
            }}
          >
            <LabeledInput
              label="New email address"
              name="email"
              type="email"
              autoComplete="email"
            />
          </ProvenChange>
        )}
      </WayIn>
      <Message message={action.message} />
    </>
  );
}

interface WayInProps {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}

const WayIn = ({ icon, title, description, children }: WayInProps) => (
  <Item role="listitem" variant="outline" size="sm">
    <ItemMedia variant="icon">{icon}</ItemMedia>
    <ItemContent className="min-w-40">
      <ItemTitle>{title}</ItemTitle>
      <ItemDescription>{description}</ItemDescription>
    </ItemContent>
    <ItemActions>{children}</ItemActions>
  </Item>
);
