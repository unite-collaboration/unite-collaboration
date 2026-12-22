import type { Actor } from "@unite/contracts";
import { SyncClient } from "@unite/sync";
import { useEffect, useState } from "react";
import { isLinkPage, LinkPage } from "./link-pages";
import { useAddress } from "./route";
import { leave, rememberedActor } from "./session";
import { Shell } from "./shell";
import { SignIn } from "./sign-in";
import { SyncProvider } from "./use-sync";

export function App() {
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

  if (failed) return <p className="p-6">This browser does not allow storing data on the device.</p>;
  if (!client) return null;
  return (
    <SyncProvider client={client}>
      <Shell onSignIn={onSignIn} />
    </SyncProvider>
  );
}
