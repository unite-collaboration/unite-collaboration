import type { EntityDataByType, IssuedInvoice } from "@unite/contracts";
import type { Look } from "../assets/look.js";
import type { PlainBlock } from "../documents/markdown.js";

/** A proposal with all that it says, the way it is right now or was when it was sent. */
export interface PrintedProposal extends Pick<IssuedInvoice, "seller" | "buyer" | "currency"> {
  proposal: EntityDataByType["proposal"];
  items: readonly EntityDataByType["line_item"][];
  /** What is written to the customer. */
  text: readonly PlainBlock[];
  language: "de" | "en";
  /** The day it has on it. */
  day: string;
  isSmallBusiness: boolean;
  /** Only in those sent while the settings had a logo and a colour. They have to stay the way the customer has got them. */
  brand?: { logoId: string | null; color: string };
  /** Left out for the template that unite comes with. */
  look?: Look;
}
