import type { Actor } from "@unite/contracts";
import { Entrance } from "@/components/entrance";
import { ActionButton, Message } from "@/components/form";
import { LinkButton } from "@/components/link-button";
import { Button } from "@/components/ui/button";
import { FieldDescription } from "@/components/ui/field";
import { useAgentConsent } from "@/hooks/use-agent-consent";
import { t } from "@/lib/i18n";
import { SignIn } from "./sign-in";

/** The agent sent somebody here, who decides whether it may work in unite for them. */
export function ConnectAgent({ actor, query }: { actor: Actor; query: string }) {
  const { visitor, isSignedOut, isAnswered, busy, message, answer } = useAgentConsent(query);
  if (isSignedOut) return <SignIn />;
  if (!visitor) {
    if (!message) return null;
    return (
      <Entrance title={t("The agent cannot be connected")}>
        <Message message={message} />
        <LinkButton variant="outline" href="/today">
          {t("Go to unite")}
        </LinkButton>
      </Entrance>
    );
  }
  if (isAnswered) {
    return (
      <Entrance title={t("Allowed. Go back to where you came from")}>
        <p className="text-sm">{t("You can close this page if it stays open.")}</p>
        <LinkButton variant="outline" href="/today">
          {t("Go to unite")}
        </LinkButton>
      </Entrance>
    );
  }
  const { name, host } = visitor;
  return (
    <Entrance
      title={t("Let {name} into unite?", { name })}
      description={t(
        "It can then read and change whatever you can, your private conversations included. Everyone sees that it was your agent.",
      )}
    >
      <p className="text-sm">
        {t("You are signed in as {name}.", { name: actor.name })}{" "}
        {host
          ? t("The access goes to {host}.", { host })
          : t("The access goes to a program on this computer.")}
      </p>
      <Message message={message} />
      <div className="flex flex-col gap-3">
        <ActionButton busy={busy} onClick={() => void answer(true)}>
          {t("Allow")}
        </ActionButton>
        <Button variant="outline" disabled={busy} onClick={() => void answer(false)}>
          {t("Cancel")}
        </Button>
        <FieldDescription className="text-center">
          {t(
            "Only allow this if you have just started it yourself. You can end it in the settings at any time.",
          )}
        </FieldDescription>
      </div>
    </Entrance>
  );
}
