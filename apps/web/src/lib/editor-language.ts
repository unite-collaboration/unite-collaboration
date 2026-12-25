import { de, en } from "@blocknote/core/locales";
import { hasFinger } from "./finger";
import { language, t } from "./i18n";

const own = language === "de" ? de : en;

const invitation = hasFinger ? t("Write something") : t("Write, or press / for more");

/** What the editor says, with an invitation to write instead of an explanation of its menus. */
export const editorDictionary = {
  ...own,
  placeholders: {
    ...own.placeholders,
    default: invitation,
    emptyDocument: invitation,
  },
};
