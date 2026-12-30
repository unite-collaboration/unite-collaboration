import { language, translate } from "./i18n";

/** Words that mean something else on a button. */
const optionNames: Record<string, string> = {
  open: "Not decided yet",
  every_day: "Every day",
  biweekly: "Every two weeks",
  vat: "VAT",
  standard: "With VAT",
  reverse_charge: "Reverse charge",
  intra_community: "Goods to another EU country",
  export: "Goods outside the EU",
  outside: "Services outside the EU",
  small_business: "Small business without VAT",
  de: "German",
  en: "English",
  click: "Manual",
  schedule: "Schedule",
  before_meeting: "Before a meeting (1 hour)",
  after_meeting: "After a meeting (transcript complete)",
  on_create: "Record created",
  on_status: "Status changed",
};

const regions = new Intl.DisplayNames(language, { type: "region" });

/** "lead" becomes "Lead", and "AT" becomes "Austria". */
export const nameOfOption = (option: string) =>
  /^[A-Z]{2}$/.test(option)
    ? (regions.of(option) ?? option)
    : translate(optionNames[option] ?? option.charAt(0).toUpperCase() + option.slice(1));
