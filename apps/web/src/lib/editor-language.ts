import { de, en } from "@blocknote/core/locales";
import { language, t } from "./i18n";

const own = language === "de" ? de : en;

/** What the editor says, with an invitation to write instead of an explanation of its menus. */
export const editorDictionary = {
  ...own,
  placeholders: {
    ...own.placeholders,
    default: t("Write, or press / for more"),
    emptyDocument: t("Write, or press / for more"),
  },
};
