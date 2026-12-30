import type { AutomationType, EntityDataByType } from "@unite/contracts";

/*
 * A hundred automations two people who run a small company said they need, in their words made short, and who of them. They
 * are all there at once in `hundred.test.ts`, because that is where one of them would set off another by mistake.
 */

type Meeting = EntityDataByType["meeting"]["type"];
type Day = readonly number[] | "month end";
export type When =
  | { on: "click"; type: AutomationType }
  | { on: "schedule"; days: Day; time: string }
  | { on: "before_meeting" | "after_meeting"; meeting?: Meeting }
  | { on: "on_create"; type: AutomationType; afterClaude?: true }
  | { on: "on_status"; type: AutomationType; to: string; afterClaude?: true };

export interface Wanted {
  title: string;
  who: "anna" | "ben";
  when: When;
  asks?: true;
  /** What Claude makes while it works on it. */
  makes?: readonly AutomationType[];
}

const click = (type: AutomationType): When => ({ on: "click", type });
const at = (days: Day, time: string): When => ({ on: "schedule", days, time });
const before = (meeting?: Meeting): When => ({ on: "before_meeting", ...(meeting && { meeting }) });
const after = (meeting?: Meeting): When => ({ on: "after_meeting", ...(meeting && { meeting }) });
const made = (type: AutomationType): When => ({ on: "on_create", type });
const reached = (type: AutomationType, to: string): When => ({ on: "on_status", type, to });
/** Also when their Claude did it, as the next step of something. */
const chained = (when: When): When => ({ ...when, afterClaude: true }) as When;

const [MON, TUE, WED, THU, FRI] = [[1], [2], [3], [4], [5]];
const WEEKDAYS = [1, 2, 3, 4, 5];

type Line = [title: string, when: When, asks?: "asks" | undefined, makes?: AutomationType[]];

const anna: Line[] = [
  ["Propose what matters this week", at(MON, "07:30"), "asks"],
  ["Sort the mails of the weekend", at(MON, "08:00")],
  ["Open points before the week starts", at(MON, "09:00")],
  ["Look up what a contact does", made("contact"), undefined, ["company"]],
  ["Have we met this company before", chained(made("company"))],
  ["Briefing before external meetings", before("external")],
  ["Make tasks of what was said", after(), "asks", ["task"]],
  ["Does the opportunity move on", after(), "asks"],
  ["Is there a similar idea or ticket", made("task")],
  ["Begin with our building blocks", made("document")],
  ["Tell bugs from wishes", at([1, 2, 3, 4, 5, 6, 7], "12:00")],
  ["Collect what reproduces a bug", made("feedback")],
  ["Put a file where it belongs", made("file"), "asks", ["expense"]],
  ["Follow up on open proposals", at(TUE, "08:30"), "asks"],
  ["Set up the project", reached("proposal", "accepted"), "asks", ["project"]],
  ["Tell me that it was paid", reached("invoice", "paid")],
  ["Read the receipt", chained(made("expense"))],
  ["Write down technical decisions", at(WED, "17:00"), "asks", ["document"]],
  ["Who was waiting for this", reached("task", "done")],
  ["Bundle open questions", at(THU, "08:00"), "asks"],
  ["Draft a case while it is fresh", reached("opportunity", "won"), "asks", ["document"]],
  ["Why we lost it", reached("opportunity", "lost")],
  ["Where the time went", at(THU, "16:00")],
  ["Open invoices and missing receipts", at(FRI, "14:00")],
  ["Move the rest to Monday", at(FRI, "15:30"), "asks"],
  ["What we got done", at(FRI, "16:30")],
  ["History of a contact", click("contact")],
  ["What is new on their website", click("company")],
  ["Look for unclear wording", click("proposal")],
  ["Make a clean PDF", click("proposal")],
  ["Tasks for us and for them", click("meeting"), "asks", ["task"]],
  ["Half a page at most", click("document")],
  ["Three smaller steps", click("task"), "asks", ["task"]],
  ["Draft an update for the customer", click("task")],
  ["File the transcript with its customer", after("external"), "asks"],
  ["Who else do we know there", made("contact")],
  ["First tasks from the template", chained(made("project")), "asks", ["task"]],
  ["Draft a thank you", reached("invoice", "paid"), undefined, ["document"]],
  ["Tags and a summary", made("document")],
  ["Proposals open for ten days", at(WEEKDAYS, "09:30"), "asks", ["task"]],
  ["Is the next task due now", chained(reached("task", "done"))],
  ["Attachments of customers", at(WEEKDAYS, "13:00"), undefined, ["task"]],
  ["Technical sketch", click("idea"), undefined, ["document"]],
  ["Write acceptance criteria", click("task")],
  ["What is missing to begin", click("task")],
  ["Bug, wish or misunderstanding", click("feedback")],
  ["Take an idea apart", reached("idea", "accepted"), "asks", ["project", "task"]],
  ["List what is left", reached("project", "done")],
  ["The month in five sentences", at("month end", "18:00")],
  ["What is open after a cancellation", reached("invoice", "cancelled")],
  ["Match income with an invoice", made("income"), "asks"],
  ["Compare with earlier decisions", made("document")],
  ["Prepare the daily", at(WEEKDAYS, "08:00")],
  ["Debrief the daily", after("daily"), "asks", ["task"]],
  ["Record incoming invoices", at(MON, "08:15"), "asks", ["expense", "expense"]],
  ["Draft a proposal", reached("opportunity", "proposal"), undefined, ["proposal"]],
  ["Read a proposal once more", chained(made("proposal"))],
  ["Prepare every meeting", before()],
];

const ben: Line[] = [
  ["Briefing for the week", at(MON, "08:00")],
  ["Requests in the mails of the weekend", at(MON, "08:30"), undefined, ["task"]],
  ["Who am I going to meet", before()],
  ["Quotes and next steps", after("external"), "asks", ["task"]],
  ["Give out the tasks of the daily", after("daily"), undefined, ["task"]],
  ["Give out the tasks of the workday", after("internal"), undefined, ["task"]],
  ["Where do we know them from", made("contact")],
  ["News and size of a company", made("company")],
  ["Follow up in a week", reached("proposal", "sent"), undefined, ["task"]],
  ["Waiting for more than ten days", at(WEEKDAYS, "10:00"), "asks"],
  ["Prepare the kick-off", reached("proposal", "accepted"), "asks", ["project", "task"]],
  ["Make a transcript anonymous", made("document")],
  ["Who has said the same", made("document")],
  ["Which modules are next", at(TUE, "09:00")],
  ["The story comes first", made("document")],
  ["Draft a post", at(WED, "12:00"), "asks", ["document"]],
  ["Amount, date and category", chained(made("expense"))],
  ["Are all hours in the invoice", made("invoice"), "asks"],
  ["Shall we ask for feedback", reached("invoice", "paid"), "asks"],
  ["Move or drop what is left", at(THU, "16:00"), "asks"],
  ["Tags to find it again", made("document")],
  ["What fits into the free hour", at(WEEKDAYS, "11:00")],
  ["Look back at the week", at(FRI, "09:00")],
  ["Training around the meetings", at(FRI, "14:00"), "asks"],
  ["Is this of use for our workshops", made("file"), undefined, ["document"]],
  ["Shall the customer hear of it", reached("task", "done"), "asks"],
  ["Collect loose notes for Monday", at(FRI, "17:00"), undefined, ["document"]],
  ["Remind me in a week", click("contact"), undefined, ["task"]],
  ["Summary of a meeting", after(), "asks", ["document"]],
  ["Five sentences about somebody", click("contact")],
  ["All that is open with a company", click("company")],
  ["Say it in plain words", click("proposal")],
  ["Make it an agenda", click("document")],
  ["English next to it", click("document"), undefined, ["document"]],
  ["For and against", click("idea")],
  ["Report for the customer", click("project"), "asks", ["document"]],
  ["What we learned", reached("project", "done"), "asks", ["document"]],
  ["Find the idea it belongs to", made("feedback"), "asks"],
  ["Missing receipts", at("month end", "10:00")],
  ["What could follow the workshop", after("external"), "asks"],
  ["Welcome a customer", reached("company", "customer"), "asks", ["task"]],
  ["Why not, and ask again later", reached("proposal", "declined"), "asks", ["task"]],
];

const of =
  (who: Wanted["who"]) =>
  ([title, when, asks, makes]: Line): Wanted => ({
    title,
    who,
    when,
    ...(asks && { asks: true }),
    ...(makes && { makes }),
  });

export const hundred: readonly Wanted[] = [...anna.map(of("anna")), ...ben.map(of("ben"))];
