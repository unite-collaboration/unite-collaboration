import type { Correspondence } from "@unite/contracts";
import type { LocalEntity } from "@unite/sync";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";

/**
 * What was written and arranged with a contact or a company. It comes from Google each time and is never kept on the
 * device. Undefined until it is there, and if there is no way to ask.
 */
export function useCorrespondence({ id, data }: LocalEntity<"company" | "contact">) {
  const [found, setFound] = useState<{ id: string; answer: Correspondence }>();
  // With another address, there is something else to find.
  useEffect(() => {
    let isHere = true;
    request<Correspondence>("GET", `correspondence/${id}`).then(
      (answer) => isHere && setFound({ id, answer }),
      // Without a connection there is nothing to show, and nothing to do about it.
      () => {},
    );
    return () => {
      isHere = false;
    };
  }, [id, data.email]);
  return found?.id === id ? found.answer : undefined;
}
