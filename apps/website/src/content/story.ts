import type { Tone } from "./features";

/** Whoever visits the website is Robin, and next to them is their Claude. */
export type Who = "you" | "claude";

/**
 * Where somebody is from a moment on. Moments are between 0 and 1, the beginning and the end of a scene. Places are in points of a
 * window of 1280 by 820, as in the pictures of a Mac: look at them again when the pictures are new.
 */
export interface Stop {
  at: number;
  x: number;
  y: number;
  /** Goes along with what is written, or with the card of this number. */
  along?: "words" | number;
  /** What they do there, in a few words. */
  says?: string;
  /** Their words are on the left, so that they hide nothing. */
  isLeft?: boolean;
}

/** What the window shows from a moment on: at least this much around this place. */
export interface Look {
  at: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Thing {
  is: "mac" | "phone" | "lock";
  /** Its picture, and the ones that take its place later. */
  shots?: { name: string; at: number }[];
  x: number;
  y: number;
  w: number;
  /** When it comes in, if it is not there from the start. */
  at?: number;
}

/** A card of the first picture that somebody carries to another place. */
export interface Card {
  x: number;
  y: number;
  w: number;
  h: number;
  toX: number;
  toY: number;
  from: number;
  to: number;
  /** The part of the column it comes to that moves down for it, by its height. */
  makesRoom?: { x: number; y: number; w: number; h: number };
  /** The colour of the column it leaves. */
  tone: "gray" | "blue";
}

export interface Scene {
  id: string;
  tone: Tone;
  label: string;
  title: string;
  text: string;
  /** For those who cannot see it. */
  alt: string;
  deeds: { who: Who; at: number; text: string }[];
  things: Thing[];
  looks: Look[];
  stops: Record<Who, Stop[]>;
  /** Lines of a text, as x, y, width and height. They appear one after the other. */
  words?: { from: number; to: number; lines: [number, number, number, number][] };
  cards?: Card[];
}

const ALL = { x: 640, y: 410, w: 1400, h: 900 };
const mac = (...shots: [name: string, at: number][]): Thing => ({
  is: "mac",
  shots: shots.map(([name, at]) => ({ name, at })),
  x: 0,
  y: 0,
  w: 1280,
});

/** One job of the invented studio in the demo, from the talk to the money. */
export const scenes: Scene[] = [
  {
    id: "before",
    tone: "violet",
    label: "Before the talk",
    title: "It is prepared before you are",
    text: "You wrote down once how you like to go into a meeting. An hour before each one, your Claude reads up on it and writes the agenda.",
    alt: "The preparation of a meeting on a Mac, with three questions",
    deeds: [
      { who: "claude", at: 0.08, text: "Starts by itself, an hour before" },
      { who: "claude", at: 0.3, text: "Writes what to ask" },
      { who: "you", at: 0.82, text: "Read it on the way there" },
    ],
    things: [mac(["mac-preparation", 0])],
    looks: [
      { at: 0, ...ALL },
      { at: 0.24, x: 560, y: 285, w: 780, h: 640 },
    ],
    stops: {
      claude: [
        { at: 0, x: 800, y: 201, says: "Prepare meetings" },
        { at: 0.3, x: 330, y: 440, along: "words", says: "Writing" },
        { at: 0.9, x: 700, y: 500 },
      ],
      you: [
        { at: 0, x: 10, y: 800 },
        { at: 0.4, x: 300, y: 316 },
        { at: 0.86, x: 690, y: 425, says: "Good questions" },
      ],
    },
    words: {
      from: 0.32,
      to: 0.78,
      lines: [
        [318, 426, 330, 28],
        [318, 456, 330, 28],
        [318, 486, 330, 28],
      ],
    },
  },
  {
    id: "talk",
    tone: "violet",
    label: "In the talk",
    title: "You talk. No bot joins.",
    text: "Put the iPhone on the table, or let the Mac listen to the call. Who said what is understood on your device, in 25 European languages. The sound never leaves it.",
    alt: "An iPhone that records a meeting on its lock screen, and next to it the transcript with the names of everybody",
    deeds: [
      { who: "you", at: 0.08, text: "Record from the lock screen" },
      { who: "claude", at: 0.2, text: "Waits outside" },
      { who: "you", at: 0.6, text: "Find every word next to its name" },
    ],
    things: [
      { is: "lock", x: 300, y: 80, w: 304 },
      {
        is: "phone",
        shots: [{ name: "iphone-transcript", at: 0 }],
        x: 676,
        y: 80,
        w: 304,
        at: 0.42,
      },
    ],
    looks: [
      { at: 0, x: 500, y: 410, w: 560, h: 800 },
      { at: 0.6, x: 740, y: 410, w: 640, h: 800 },
    ],
    stops: {
      you: [
        { at: 0, x: 616, y: 632, says: "Recording" },
        { at: 0.62, x: 660, y: 545, says: "That was me", isLeft: true },
      ],
      claude: [
        { at: 0, x: 690, y: 250, says: "Not in the room" },
        { at: 0.56, x: 1010, y: 150 },
      ],
    },
  },
  {
    id: "after",
    tone: "rose",
    label: "After the talk",
    title: "One click, and it is written down",
    text: "Claude turns what was said into a result. Every line leads to the second it was said, and what somebody promised becomes a task.",
    alt: "The result of the meeting, with times that lead into the transcript",
    deeds: [
      { who: "you", at: 0.08, text: "Press “Debrief meetings”" },
      { who: "claude", at: 0.25, text: "Writes the result, with the times" },
      { who: "you", at: 0.82, text: "Read it, and change what you like" },
    ],
    things: [mac(["mac-meeting", 0])],
    looks: [
      { at: 0, x: 560, y: 300, w: 760, h: 620 },
      { at: 0.28, x: 565, y: 440, w: 760, h: 560 },
    ],
    stops: {
      you: [
        { at: 0, x: 494, y: 150, says: "Debrief meetings" },
        { at: 0.3, x: 300, y: 316 },
        { at: 0.88, x: 720, y: 566, says: "Exactly", isLeft: true },
      ],
      claude: [
        { at: 0, x: 800, y: 201 },
        { at: 0.24, x: 330, y: 440, along: "words", says: "Writing" },
        { at: 0.94, x: 690, y: 670 },
      ],
    },
    words: {
      from: 0.26,
      to: 0.8,
      lines: [
        [316, 426, 502, 25],
        [316, 451, 502, 24],
        [316, 475, 502, 26],
        [316, 520, 502, 28],
        [316, 550, 502, 28],
        [316, 580, 502, 28],
        [316, 626, 502, 28],
        [316, 656, 502, 28],
      ],
    },
  },
  {
    id: "work",
    tone: "rose",
    label: "The work",
    title: "Side by side, on one board",
    text: "You see where Claude is and what it does, as with everybody else in the team. Whatever it changes is in the history, and can be taken back.",
    alt: "A board of tasks, on which Robin and Claude move their cards",
    deeds: [
      { who: "you", at: 0.12, text: "Put an idea aside for later" },
      { who: "claude", at: 0.5, text: "Finishes a task, and moves it to Done" },
    ],
    things: [mac(["mac-tasks", 0])],
    looks: [
      { at: 0, ...ALL },
      { at: 0.2, x: 640, y: 380, w: 860, h: 640 },
      { at: 0.7, x: 880, y: 400, w: 860, h: 640 },
    ],
    stops: {
      you: [
        { at: 0, x: 452, y: 280, says: "Not now" },
        { at: 0.16, x: 0, y: 0, along: 0, says: "Someday" },
      ],
      claude: [
        { at: 0, x: 666, y: 526, says: "Reading the interviews" },
        { at: 0.5, x: 0, y: 0, along: 1, says: "Done", isLeft: true },
      ],
    },
    cards: [
      { x: 280, y: 271, w: 190, h: 59, toX: 941, toY: 338, from: 0.18, to: 0.46, tone: "gray" },
      {
        ...{ x: 494, y: 518, w: 206, h: 144, toX: 1160, toY: 168, from: 0.54, to: 0.86 },
        makesRoom: { x: 1160, y: 166, w: 120, h: 636 },
        tone: "blue",
      },
    ],
  },
  {
    id: "bills",
    tone: "amber",
    label: "The bills",
    title: "Not sure? Claude asks you.",
    text: "On Mondays at eight, it looks for new bills in the mailbox you have connected to it. What it would do becomes a task: take away what you do not want, and it goes on.",
    alt: "An automation that waits for an answer, and the task in which Claude asks",
    deeds: [
      { who: "claude", at: 0.08, text: "Has found three bills" },
      { who: "you", at: 0.6, text: "Take one of them away" },
      { who: "claude", at: 0.88, text: "Records the other two" },
    ],
    things: [mac(["mac-automation", 0], ["mac-question", 0.4], ["mac-decided", 0.68])],
    looks: [
      { at: 0, x: 600, y: 330, w: 900, h: 680 },
      { at: 0.24, x: 565, y: 275, w: 760, h: 620 },
    ],
    stops: {
      claude: [
        { at: 0, x: 800, y: 195, says: "Three new bills" },
        { at: 0.46, x: 806, y: 108, says: "Which ones?", isLeft: true },
        { at: 0.9, x: 790, y: 425, says: "On it", isLeft: true },
      ],
      you: [
        { at: 0, x: 10, y: 800 },
        { at: 0.32, x: 640, y: 236 },
        { at: 0.64, x: 290, y: 417, says: "Not this one", isLeft: true },
      ],
    },
  },
  {
    id: "money",
    tone: "emerald",
    label: "The money",
    title: "And then it is paid",
    text: "Mark the invoice as paid, and the outlook follows, on every device at once. You always know whether the money is enough.",
    alt: "An invoice that was paid on a Mac, and the financial outlook on an iPhone",
    deeds: [
      { who: "you", at: 0.12, text: "Mark it as paid" },
      { who: "claude", at: 0.6, text: "Sees it at once, as everybody does" },
    ],
    things: [
      mac(["mac-invoice", 0], ["mac-paid", 0.34]),
      { is: "phone", shots: [{ name: "iphone-finances", at: 0 }], x: 880, y: 110, w: 290, at: 0.5 },
    ],
    looks: [
      { at: 0, x: 580, y: 330, w: 760, h: 620 },
      { at: 0.62, x: 890, y: 400, w: 720, h: 740 },
    ],
    stops: {
      you: [
        { at: 0, x: 640, y: 262 },
        { at: 0.24, x: 842, y: 160, says: "Paid" },
        { at: 0.94, x: 776, y: 606 },
      ],
      claude: [
        { at: 0, x: 440, y: 480 },
        { at: 0.68, x: 866, y: 300, says: "All covered", isLeft: true },
        { at: 0.94, x: 856, y: 606 },
      ],
    },
  },
];
