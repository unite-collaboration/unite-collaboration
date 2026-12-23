import type { TypeWithDoc } from "@unite/contracts";
import type { Body } from "@unite/sync";
import { useEffect, useState } from "react";
import { useSync } from "./use-sync";

/** Opens the text of a record for as long as it is on the page. What was written last is always saved. */
export function useBody(type: TypeWithDoc, id: string): Body | undefined {
  const client = useSync();
  // Texts opened before everything was loaded anew are no longer up to date.
  const { resets } = client;
  const [body, setBody] = useState<Body>();

  useEffect(() => {
    let opened: Body | undefined;
    let isActive = true;
    void client.openBody(type, id).then((result) => {
      opened = result;
      if (isActive) setBody(result);
      else result.close();
    });
    const save = () => void opened?.flush();
    addEventListener("pagehide", save);
    addEventListener("visibilitychange", save);
    return () => {
      isActive = false;
      setBody(undefined);
      opened?.close();
      removeEventListener("pagehide", save);
      removeEventListener("visibilitychange", save);
    };
  }, [client, resets, type, id]);
  return body;
}
