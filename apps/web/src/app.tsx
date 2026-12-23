import { type Actor, agentConsentPage, signInPages } from "@unite/contracts";
import { SyncClient } from "@unite/sync";
import { useEffect, useState } from "react";
import { Entrance } from "@/components/entrance";
import { Failure } from "@/components/failure";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SyncProvider } from "@/hooks/use-sync";
import { t } from "@/lib/i18n";
import { useAddress } from "@/lib/route";
import { leave, rememberedActor } from "@/lib/session";
import { ConnectAgent } from "@/pages/connect-agent";
import { SignedIn, SignIn } from "@/pages/sign-in";
import { Shell } from "./shell";

export function App() {
  return (
    <TooltipProvider>
      <Failure>
        <Entry />
      </Failure>
      <Toaster />
    </TooltipProvider>
  );
}

/** What somebody sees depends on whether they come from Google, and on whether they are signed in. */
function Entry() {
  const [actor, setActor] = useState(rememberedActor);
  const { section, id, query } = useAddress();
  if (section === signInPages.done) return <SignedIn onSignIn={setActor} />;
  if (section === signInPages.failed) return <SignIn problem={id} />;
  if (!actor) return <SignIn />;
  if (section === agentConsentPage) return <ConnectAgent actor={actor} query={query} />;
  return <Workspace key={actor.id} actor={actor} />;
}

function Workspace({ actor }: { actor: Actor }) {
  const [client, setClient] = useState<SyncClient>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const opening = SyncClient.open({ url: location.origin, actorId: actor.id });
    let active = true;
    opening.then(
      (opened) => active && setClient(opened),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
      opening.then((opened) => opened.close()).catch(() => {});
    };
  }, [actor.id]);

  useEffect(() => {
    const check = () => client?.status === "erased" && void leave(actor.id);
    check();
    return client?.watch("status", check);
  }, [client, actor.id]);

  if (failed) {
    return (
      <Entrance title={t("unite cannot start here")}>
        <p>{t("This browser does not allow storing data on the device.")}</p>
      </Entrance>
    );
  }
  if (!client) return null;
  return (
    <SyncProvider client={client}>
      <Shell />
    </SyncProvider>
  );
}
