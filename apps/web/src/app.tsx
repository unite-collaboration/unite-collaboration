import type { Actor } from "@unite/contracts";
import { SyncClient } from "@unite/sync";
import { useEffect, useState } from "react";
import { Entrance } from "@/components/entrance";
import { Failure } from "@/components/failure";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SyncProvider } from "@/hooks/use-sync";
import { useAddress } from "@/lib/route";
import { leave, rememberedActor } from "@/lib/session";
import { isLinkPage, LinkPage } from "@/pages/link";
import { SignIn } from "@/pages/sign-in";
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

/** What somebody sees depends on whether they came with a link, and on whether they are signed in. */
function Entry() {
  const [actor, setActor] = useState(rememberedActor);
  const { section, id } = useAddress();
  if (isLinkPage(section) && section && id) {
    return <LinkPage key={id} section={section} token={id} onSignIn={setActor} />;
  }
  if (!actor) return <SignIn onSignIn={setActor} />;
  return <Workspace key={actor.id} actor={actor} onSignIn={setActor} />;
}

function Workspace({ actor, onSignIn }: { actor: Actor; onSignIn: (actor: Actor) => void }) {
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
      <Entrance title="unite cannot start here">
        <p>This browser does not allow storing data on the device.</p>
      </Entrance>
    );
  }
  if (!client) return null;
  return (
    <SyncProvider client={client}>
      <Shell onSignIn={onSignIn} />
    </SyncProvider>
  );
}
