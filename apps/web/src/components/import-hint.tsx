import { t } from "@/lib/i18n";

const GUIDE =
  "https://github.com/unite-collaboration/unite-collaboration/blob/main/apps/docs/src/content/docs/agents/import.md";

/** Nobody has to begin with nothing. Few people would expect that the agent can do this. */
export const ImportHint = () => (
  <>
    {t("An agent can bring your data over from Notion.")}{" "}
    <a
      href={GUIDE}
      target="_blank"
      rel="noreferrer"
      className="whitespace-nowrap underline underline-offset-4"
    >
      {t("How it works")}
    </a>
  </>
);
