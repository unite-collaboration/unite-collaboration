import { rememberedActor } from "@/lib/session";
import { useActors } from "./use-sync";

/** Who is signed in here. */
export function useOwnActor() {
  const remembered = rememberedActor();
  return useActors().find(({ id }) => id === remembered?.id) ?? remembered;
}
