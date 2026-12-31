import type { Tone } from "./features";

/** Robin, whom the story is about, and their Claude. */
export type Who = "you" | "claude";

/**
 * Where somebody is from a moment on. Moments are between 0 and 1, the beginning and the end of a scene. Places are in points of a
 * window of 1280 by 820, as in the pictures of a Mac: look at them again when the pictures are new.
 */
export interface Stop {
  at: number;
  x: number;
  y: number;
  /** Goes along with what is written, with the records that appear, or with the card of this number. */
  along?: "words" | "records" | number;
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
  is: "mac" | "phone" | "lock" | "page";
  /** Of a page: its picture in `src/demo/assets`, and by how many degrees it is turned. */
  page?: string;
  turn?: number;
  /** Its picture, and the ones that take its place later. The records on it are not there until their moment comes. */
  shots?: { name: string; at: number; records?: Look[] }[];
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
  things: Thing[];
  looks: Look[];
  stops: Record<Who, Stop[]>;
  /** Lines of a text, as x, y, width and height. They appear one after the other. */
  words?: { from: number; to: number; lines: [number, number, number, number][] };
  cards?: Card[];
  /** From this moment on, both give each other a high five as soon as they are next to each other. What flies then fits to the scene. */
  meets?: { at: number; with: "sparks" | "shapes" };
  /** For how many screens of scrolling it stays. Without it, two. */
  long?: number;
}

const ALL = { x: 640, y: 410, w: 1400, h: 900 };
const mac = (...shots: [name: string, at: number, records?: Look[]][]): Thing => ({
  is: "mac",
  shots: shots.map(([name, at, records]) => ({ name, at, records })),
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
    title: "Claude prepares the meeting",
    text: "An hour before, Robin finds the agenda.",
    alt: "The preparation of a meeting on a Mac, with three questions",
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
    title: "Robin talks. No bot joins.",
    text: "The iPhone writes down who said what. The sound never leaves it.",
    alt: "An iPhone that records a meeting on its lock screen, and next to it the transcript with the names of everybody",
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
        { at: 0.62, x: 660, y: 576, says: "That was me", isLeft: true },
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
    title: "One talk becomes real work",
    text: "Not only a summary: new tasks, and the contact is up to date.",
    alt: "What came of the meeting: tasks, an opportunity and feedback, and then the contact with what Claude has learned",
    long: 3.4,
    things: [
      mac(
        ["mac-meeting", 0],
        [
          "mac-outcome",
          0.36,
          [
            { at: 0.42, x: 321, y: 204, w: 494, h: 75 },
            { at: 0.46, x: 321, y: 280, w: 494, h: 68 },
            { at: 0.5, x: 321, y: 349, w: 494, h: 68 },
            { at: 0.55, x: 321, y: 418, w: 494, h: 76 },
            { at: 0.59, x: 321, y: 495, w: 494, h: 76 },
            { at: 0.63, x: 321, y: 572, w: 494, h: 98 },
          ],
        ],
        [
          "mac-contact",
          0.72,
          [
            { at: 0.79, x: 321, y: 350, w: 494, h: 90 },
            { at: 0.86, x: 312, y: 562, w: 512, h: 124 },
          ],
        ],
      ),
    ],
    looks: [
      { at: 0, x: 560, y: 300, w: 760, h: 620 },
      { at: 0.2, x: 565, y: 440, w: 760, h: 560 },
      { at: 0.42, x: 568, y: 400, w: 660, h: 580 },
      { at: 0.78, x: 568, y: 380, w: 660, h: 600 },
      { at: 0.92, x: 568, y: 460, w: 660, h: 580 },
    ],
    stops: {
      you: [
        { at: 0, x: 494, y: 150, says: "Debrief meetings" },
        { at: 0.24, x: 300, y: 316 },
        { at: 0.44, x: 520, y: 172, says: "Real tasks" },
        { at: 0.76, x: 600, y: 118 },
        { at: 0.96, x: 720, y: 600, says: "Good to know" },
      ],
      claude: [
        { at: 0, x: 800, y: 201 },
        { at: 0.16, x: 330, y: 440, along: "words", says: "Writing" },
        { at: 0.42, x: 815, y: 280, along: "records", says: "New task" },
        { at: 0.55, x: 815, y: 490, along: "records", says: "Opportunity" },
        { at: 0.63, x: 815, y: 670, along: "records", says: "What Ida said" },
        { at: 0.79, x: 815, y: 440, along: "records", says: "Ida Brandt" },
      ],
    },
    words: {
      from: 0.14,
      to: 0.33,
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
    text: "Robin always sees what Claude is doing.",
    alt: "A board of tasks, on which Robin and Claude move their cards",
    things: [mac(["mac-tasks", 0])],
    looks: [
      { at: 0, ...ALL },
      { at: 0.2, x: 640, y: 380, w: 860, h: 640 },
      { at: 0.4, x: 880, y: 400, w: 860, h: 640 },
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
        ...{ x: 494, y: 514, w: 206, h: 148, toX: 1160, toY: 164, from: 0.54, to: 0.86 },
        makesRoom: { x: 1160, y: 166, w: 120, h: 636 },
        tone: "blue",
      },
    ],
  },
  {
    id: "deck",
    tone: "amber",
    label: "The presentation",
    title: "The document becomes a deck",
    text: "Claude fills in the studio’s template, and every page fits.",
    alt: "A document, and the finished deck that Claude has made of it, page by page",
    long: 3,
    things: [
      mac(
        ["mac-document", 0],
        [
          "mac-asset",
          0.38,
          [
            { at: 0.44, x: 318, y: 130, w: 502, h: 286 },
            { at: 0.52, x: 318, y: 429, w: 502, h: 286 },
          ],
        ],
      ),
      { is: "page", page: "programme-deck-2", x: 858, y: 120, w: 372, turn: 2, at: 0.62 },
      { is: "page", page: "programme-deck-3", x: 838, y: 302, w: 372, turn: -3, at: 0.7 },
      { is: "page", page: "programme-deck-4", x: 866, y: 486, w: 372, turn: 2, at: 0.78 },
    ],
    looks: [
      { at: 0, x: 565, y: 330, w: 760, h: 640 },
      { at: 0.44, x: 568, y: 400, w: 660, h: 640 },
      { at: 0.66, x: 780, y: 430, w: 980, h: 720 },
    ],
    stops: {
      you: [
        { at: 0, x: 300, y: 316 },
        { at: 0.14, x: 474, y: 172, says: "Make a deck" },
        { at: 0.48, x: 306, y: 560 },
        { at: 0.7, x: 306, y: 420, says: "That looks like us" },
        { at: 0.93, x: 790, y: 740 },
      ],
      claude: [
        { at: 0, x: 800, y: 560 },
        { at: 0.2, x: 700, y: 400, says: "Reading" },
        { at: 0.44, x: 815, y: 430, along: "records", says: "Page by page" },
        { at: 0.62, x: 1226, y: 200 },
        { at: 0.74, x: 1206, y: 400, says: "It all fits", isLeft: true },
        { at: 0.93, x: 870, y: 740 },
      ],
    },
    meets: { at: 0.91, with: "shapes" },
  },
  {
    id: "bills",
    tone: "amber",
    label: "The bills",
    title: "Not sure? Claude asks.",
    text: "Robin decides which bills count.",
    alt: "An automation that waits for an answer, and the task in which Claude asks",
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
    text: "One click, and the outlook follows on every device.",
    alt: "An invoice that was paid on a Mac, and the financial outlook on an iPhone",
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
        { at: 0.94, x: 783, y: 606 },
      ],
      claude: [
        { at: 0, x: 440, y: 480 },
        { at: 0.68, x: 866, y: 300, says: "All covered", isLeft: true },
        { at: 0.94, x: 850, y: 606 },
      ],
    },
    meets: { at: 0.92, with: "sparks" },
  },
];
