import { useEffect } from "react";
import { accountApi } from "@/lib/account";
import { language } from "@/lib/i18n";

/** Emails and notifications are written on the server, in the language somebody uses the app in. */
export function useKeepLanguage() {
  useEffect(() => {
    const keep = async () => {
      const account = await accountApi.get();
      if (account && account.language !== language) await accountApi.change({ language });
    };
    // Offline, or signed out. There will be another start.
    void keep().catch(() => {});
  }, []);
}
