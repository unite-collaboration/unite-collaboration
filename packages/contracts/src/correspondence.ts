/** An email between somebody here and a customer. It stays at Google: nothing of it is stored here. */
export interface CustomerMail {
  id: string;
  /** Whose mailbox it is in. */
  actorId: string;
  at: string;
  subject: string;
  /** How it begins. */
  preview: string;
  /** Otherwise somebody here has written it. */
  isFromCustomer: boolean;
  /** Which address of the customer it is about. */
  address: string;
  /** Leads to it at Google. Only for the person whose mailbox it is in. */
  href: string | null;
}

/** An appointment with a customer, from the calendar of somebody here. */
export interface CustomerEvent {
  id: string;
  /** Who of us has it in their calendar. */
  actorIds: string[];
  title: string;
  /** A moment, or a day if it takes the whole day. */
  startsAt: string;
  isAllDay: boolean;
  isOver: boolean;
  href: string | null;
}

/** What somebody can see of what went on with a customer lately. */
export interface Correspondence {
  /** False if there is nobody whose emails or calendar could be looked at, or no address to look for. */
  isOn: boolean;
  /** Whether the others see what is from the reader. */
  isShared: boolean;
  /** False if Google did not answer for somebody. */
  isComplete: boolean;
  /** The latest first. */
  mails: CustomerMail[];
  /** What is still to come, the next first, then what is over, the latest first. */
  events: CustomerEvent[];
}
