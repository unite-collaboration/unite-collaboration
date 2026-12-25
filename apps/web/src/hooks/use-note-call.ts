import type { LocalEntity } from "@unite/sync";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { hrefOf } from "@/lib/links";
import { navigate } from "@/lib/route";
import { rememberedActor } from "@/lib/session";
import { useClient } from "./use-sync";

/**
 * Writes down that somebody has just talked to a contact. A call is a meeting like any other, so it counts as the
 * last time they met, and there is room for notes, which are what opens.
 */
export function useNoteCall({ id, data }: LocalEntity<"contact">) {
  const client = useClient();
  const [isBusy, setIsBusy] = useState(false);
  return {
    isBusy,
    noteCall: async () => {
      setIsBusy(true);
      try {
        const meetingId = await client.create("meeting", {
          title: t("Call with {name}", { name: data.name }),
          type: "external",
          startsAt: new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString(),
          ...(data.companyId && { companyId: data.companyId }),
        });
        await client.create("attendee", { meetingId, contactId: id });
        const me = rememberedActor()?.id;
        if (me) await client.create("attendee", { meetingId, actorId: me });
        navigate(hrefOf({ type: "meeting", id: meetingId }));
      } finally {
        setIsBusy(false);
      }
    },
  };
}
