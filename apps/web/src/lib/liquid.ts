/**
 * The liquid in the u of the logo. Lengths are in units of `docs/brand/mark.png`, which is 1024 wide, with y
 * pointing down. The u is a tube around a line: down at x = 256, half a circle around the middle, up at x = 768.
 */
const MIDDLE = 512;
const BEND = 256;
/** From the line in the middle of the tube to the inside of the glass. */
const INSIDE = 150;
const TAU = Math.PI * 2;

/** Above the top of the glass, so that nothing of the surface shows and the u looks like the still mark. */
const FULL = 60;
const SETTLED = 204;
/** Below the bottom of the glass, and just below its top. */
const EMPTY = 950;
const BRIM = 124;
const SETTLING = 2.6;

/** Once from side to side and back. */
const SWAY = TAU / 2.7;
const SWAY_DAMPING = 0.085;
const SWAY_LIMIT = 66;
/** The surface in each arm also rocks by itself, much faster. */
const ROCK = TAU / 1.05;
const ROCK_DAMPING = 0.13;

/** Those that are always there, and those a finger makes. */
const OWN = 12;
const TRAIL = 22;
/** Kept for a tap, however much somebody has stirred before. */
const SPLASH = 14;
export const BUBBLES = OWN + TRAIL + SPLASH;

/** How far around it a finger moves the liquid. The shader uses the same numbers. */
export const REACH = 130;
/** Further, and colours of one arm would show up in the other. */
const DRAG_LIMIT = 90;
const DRAG = TAU * 1.25;
const DRAG_DAMPING = 0.2;
/** How far a finger moves until there is another bubble. */
const PER_BUBBLE = 95;

interface Bubble {
  x: number;
  y: number;
  /** How big it gets. */
  size: number;
  /** Where in the arm it rises, from the middle of it. */
  lane: number;
  /** Those further back are fainter. */
  strength: number;
  phase: number;
  /** Seconds since it appeared, negative while it waits. */
  age: number;
  /** Seconds since it reached the surface. */
  up: number;
  /** Comes once, from a finger, instead of again and again. */
  once?: boolean;
}

/** The pointer, as if it was in the liquid. */
interface Finger {
  x: number;
  y: number;
  /** Where it is going to be: it is a little slower than the pointer, so that nothing jumps. */
  toX: number;
  toY: number;
  /** From 0, not there, to 1. */
  touch: number;
  /** How far it has pulled the liquid along, which swings back like jelly. */
  dragX: number;
  dragY: number;
  dragSpeedX: number;
  dragSpeedY: number;
  /** Since the last bubble. */
  moved: number;
}

export interface Liquid {
  time: number;
  /** From 0, exactly the still mark, to 1. */
  life: number;
  /** Where the surface is when nothing moves. */
  level: number;
  /** From 0, empty, to 1, up to the brim, if somebody fills it. Otherwise it settles by itself. */
  filled?: number;
  /** How much higher the left arm is, and the right one lower. */
  sway: number;
  swaySpeed: number;
  /** Slope of the surface. */
  rock: number;
  rockSpeed: number;
  bubbles: Bubble[];
  finger: Finger;
}

/** The bubbles of the mark, so that the picture comes alive instead of being replaced. */
const FIRST = [
  [371, 789, 20.5],
  [728, 706, 18],
  [251, 563, 13.5],
  [427, 830, 12.5],
  [783, 619, 12.5],
  [743, 532, 9.5],
  [291, 486, 8.5],
] as const;

const glow = (x: number, width: number) => Math.exp(-(x * x) / (width * width));

const between = (from: number, to: number) => from + Math.random() * (to - from);

/** Low in the bend, mostly small, now and then a big one. */
function newBubble(wait: number): Bubble {
  // More under the arms than under the middle, where they would all creep along the glass.
  const aside = between(0.07, 0.42) * Math.PI;
  const angle = Math.random() < 0.5 ? aside : Math.PI - aside;
  const distance = BEND + between(-40, 105);
  return {
    x: MIDDLE - Math.cos(angle) * distance,
    y: MIDDLE + Math.sin(angle) * distance,
    size: 8.5 + 13 * Math.random() ** 1.6,
    lane: between(-85, 85),
    strength: between(0.75, 1),
    phase: between(0, TAU),
    age: -wait,
    up: 0,
  };
}

/** Waits until a finger needs it. */
const unused = (): Bubble => ({ ...newBubble(Number.POSITIVE_INFINITY), once: true });

export function createLiquid(): Liquid {
  return {
    finger: {
      x: MIDDLE,
      y: MIDDLE,
      toX: MIDDLE,
      toY: MIDDLE,
      touch: 0,
      dragX: 0,
      dragY: 0,
      dragSpeedX: 0,
      dragSpeedY: 0,
      moved: 0,
    },
    time: 0,
    life: 0,
    level: FULL,
    sway: 0,
    // Somebody has just put it down.
    swaySpeed: 95,
    rock: 0,
    rockSpeed: 0,
    bubbles: Array.from({ length: BUBBLES }, (_, index) => {
      if (index >= OWN) return unused();
      const first = FIRST[index];
      if (!first) return newBubble(between(1, 7));
      const [x, y, size] = first;
      return {
        x,
        y,
        size,
        lane: x - MIDDLE + (x < MIDDLE ? BEND : -BEND),
        strength: 1,
        phase: index,
        age: 1,
        up: 0,
      };
    }),
  };
}

/** Pushes the liquid to the left, or to the right when it is negative. */
export function push(liquid: Liquid, speed: number) {
  liquid.swaySpeed = Math.max(-240, Math.min(240, liquid.swaySpeed + speed));
}

/** How much of a finger is in the glass: 1 inside, less and less around it. */
function insideAt(x: number, y: number) {
  const lineX = x < MIDDLE ? MIDDLE - BEND : MIDDLE + BEND;
  const far =
    y > MIDDLE
      ? Math.abs(Math.hypot(x - MIDDLE, y - MIDDLE) - BEND)
      : Math.hypot(x - lineX, Math.min(0, y - BEND));
  return Math.max(0, Math.min(1, 1 - (far - INSIDE) / 110));
}

/** A finger is at a place, and came there by moving this far. */
export function touch(liquid: Liquid, x: number, y: number, byX: number, byY: number) {
  const { finger } = liquid;
  const inside = insideAt(x, y);
  if (finger.touch < 0.05) {
    finger.x = x;
    finger.y = y;
  }
  finger.toX = x;
  finger.toY = y;
  finger.touch = Math.max(finger.touch, inside);
  finger.dragSpeedX += byX * 9 * inside;
  finger.dragSpeedY += byY * 9 * inside;
  finger.moved += Math.hypot(byX, byY) * inside;
  // A fast one leaves a trail, but not everything at once.
  for (let made = 0; finger.moved > PER_BUBBLE && made < 2; made++) {
    finger.moved -= PER_BUBBLE;
    const back = Math.random();
    fizz(liquid, x - byX * back, y - byY * back, 1, OWN + TRAIL);
  }
  finger.moved = Math.min(finger.moved, PER_BUBBLE);
}

/** New bubbles around a place, if there is liquid. Uses only those before `end`. */
function fizz(liquid: Liquid, x: number, y: number, count: number, end: number) {
  let left = count;
  liquid.bubbles = liquid.bubbles.map((bubble, index) => {
    if (!left || index >= end || !bubble.once || bubble.age !== Number.NEGATIVE_INFINITY)
      return bubble;
    left--;
    const atX = x + between(-34, 34) * Math.sqrt(count);
    const atY = y + between(-34, 34) * Math.sqrt(count);
    if (insideAt(atX, atY) < 0.9 || (atY < MIDDLE && atY < surfaceAt(liquid, atX) + 25)) {
      return bubble;
    }
    const lineX = atX < MIDDLE ? MIDDLE - BEND : MIDDLE + BEND;
    return {
      x: atX,
      y: atY,
      size: 6 + 12 * Math.random() ** 1.8,
      lane: Math.max(-95, Math.min(95, atX - lineX)),
      strength: between(0.75, 1),
      phase: between(0, TAU),
      age: 0.12,
      up: 0,
      once: true,
    };
  });
}

/** Somebody taps on the glass: everything jumps. */
export function tap(liquid: Liquid, x: number, y: number) {
  const inside = insideAt(x, y);
  if (!inside) return;
  touch(liquid, x, y, 0, 0);
  push(liquid, (x < MIDDLE ? -150 : 150) * inside);
  liquid.finger.dragSpeedY -= 620 * inside;
  fizz(liquid, x, y, SPLASH, BUBBLES);
}

function follow(finger: Finger, isThere: boolean, seconds: number) {
  const nearer = 1 - Math.exp(-22 * seconds);
  finger.x += (finger.toX - finger.x) * nearer;
  finger.y += (finger.toY - finger.y) * nearer;
  const wanted = isThere ? insideAt(finger.toX, finger.toY) : 0;
  finger.touch += (wanted - finger.touch) * (1 - Math.exp(-7 * seconds));

  const damping = 2 * DRAG_DAMPING * DRAG;
  finger.dragSpeedX -= (DRAG * DRAG * finger.dragX + damping * finger.dragSpeedX) * seconds;
  finger.dragSpeedY -= (DRAG * DRAG * finger.dragY + damping * finger.dragSpeedY) * seconds;
  finger.dragX += finger.dragSpeedX * seconds;
  finger.dragY += finger.dragSpeedY * seconds;
  const far = Math.hypot(finger.dragX, finger.dragY);
  if (far > DRAG_LIMIT) {
    const kept = DRAG_LIMIT / far;
    finger.dragX *= kept;
    finger.dragY *= kept;
    finger.dragSpeedX *= kept;
    finger.dragSpeedY *= kept;
  }
}

/** Makes it boil: new bubbles from the bottom of the glass. `strength` is how many come in a second. */
export function boil(liquid: Liquid, strength: number, seconds: number) {
  if (Math.random() > strength * seconds) return;
  const angle = between(0.06, 0.94) * Math.PI;
  const distance = BEND + between(-60, 110);
  const [x, y] = [MIDDLE - Math.cos(angle) * distance, MIDDLE + Math.sin(angle) * distance];
  if (y > surfaceAt(liquid, x) + 60) fizz(liquid, x, y, 1, BUBBLES);
}

/** The shader has the same formula. In the bend there is one surface instead of two, which tilts around the middle. */
export function surfaceAt(liquid: Liquid, x: number) {
  const side = x < MIDDLE ? -1 : 1;
  const deep = Math.max(0, Math.min(1, (liquid.level - MIDDLE + 90) / 80));
  const height = side + ((x - MIDDLE) / BEND - side) * deep;
  const calm =
    liquid.level + height * liquid.sway + liquid.rock * (x - MIDDLE - side * BEND) * (1 - deep);
  const { finger } = liquid;
  return calm + 0.8 * finger.dragY * glow(x - finger.x, 80) * glow(calm - finger.y, 160);
}

/** `isTouched` says whether the finger is still there. */
export function step(liquid: Liquid, seconds: number, isTouched: boolean) {
  follow(liquid.finger, isTouched, seconds);
  liquid.time += seconds;
  const { time } = liquid;
  const settled = Math.min(1, time / SETTLING);
  liquid.life = settled * settled * (3 - 2 * settled);
  if (liquid.filled === undefined) liquid.level = FULL + (SETTLED - FULL) * liquid.life;
  else {
    const wanted = EMPTY + (BRIM - EMPTY) * liquid.filled;
    liquid.level += (wanted - liquid.level) * (time > 0 ? 1 - Math.exp(-4 * seconds) : 1);
  }

  // Keeps it going, close to its own rhythm, but never twice the same: it calms down and picks up again.
  const breath = 0.7 + 0.3 * Math.sin(time * 0.31) + 0.18 * Math.sin(time * 0.83 + 2);
  const drive = 38 * breath * Math.sin(SWAY * time) + 14 * Math.sin(1.37 * time + 1);
  // Gets stiffer the further it is, so that it never leaves the glass.
  const strain = 1 + (liquid.sway / SWAY_LIMIT) ** 4;
  const pull =
    drive * liquid.life -
    SWAY * SWAY * strain * liquid.sway -
    2 * SWAY_DAMPING * strain * SWAY * liquid.swaySpeed;
  liquid.swaySpeed += pull * seconds;
  liquid.sway += liquid.swaySpeed * seconds;

  const tilt =
    -ROCK * ROCK * liquid.rock - 2 * ROCK_DAMPING * ROCK * liquid.rockSpeed + 0.022 * pull;
  liquid.rockSpeed += tilt * seconds;
  liquid.rock = Math.max(-0.22, Math.min(0.22, liquid.rock + liquid.rockSpeed * seconds));

  liquid.bubbles = liquid.bubbles.map((bubble) => rise(liquid, bubble, seconds));
}

const POPPING = 0.45;
const POPPED = 0.75;

function rise(liquid: Liquid, bubble: Bubble, seconds: number): Bubble {
  const age = bubble.age + seconds;
  if (age < 0) return { ...bubble, age };
  if (bubble.up > POPPED) return bubble.once ? unused() : newBubble(between(0.2, 3.5));

  let { x, y, up } = bubble;
  // There is no liquid here yet.
  if (age < 0.1 && y < surfaceAt(liquid, x)) return newBubble(between(0.2, 1.5));
  const below = y > MIDDLE;
  const side = x < MIDDLE ? -1 : 1;
  const fromMiddle = Math.hypot(x - MIDDLE, y - MIDDLE);

  // The liquid carries them along: down on one side, up on the other.
  const flow = -liquid.swaySpeed;
  x += (below ? ((y - MIDDLE) / fromMiddle) * flow : 0) * seconds;
  y += (below ? (-(x - MIDDLE) / fromMiddle) * flow : -side * flow) * seconds;

  // A finger takes them along, and they make room for it.
  const { finger } = liquid;
  const awayX = x - finger.x;
  const awayY = y - finger.y;
  const away = Math.max(1, Math.hypot(awayX, awayY));
  const close = glow(away, REACH);
  const room = 260 * finger.touch * glow(away, 75);
  x += (finger.dragSpeedX * 0.6 * close + (awayX / away) * room) * seconds;
  y += (finger.dragSpeedY * 0.6 * close + (awayY / away) * room) * seconds;

  // Big ones are faster, and all of them swing a little on the way.
  const speed = (34 + bubble.size * 2.7) * liquid.life;
  y -= speed * seconds;
  x += Math.cos(age * (3.4 - bubble.size * 0.07) + bubble.phase) * 13 * liquid.life * seconds;
  // Nothing gets stuck under the middle of the bend.
  if (below) x += side * 7 * liquid.life * seconds;

  // Spreads them over the arm.
  const lineX = MIDDLE + side * BEND;
  if (y < MIDDLE + 90) x += (lineX + bubble.lane - x) * 0.45 * liquid.life * seconds;

  // Along the glass instead of through it.
  const free = INSIDE - bubble.size - 9;
  if (y > MIDDLE) {
    const distance = Math.hypot(x - MIDDLE, y - MIDDLE);
    const kept = Math.max(BEND - free, Math.min(BEND + free, distance));
    x = MIDDLE + ((x - MIDDLE) / distance) * kept;
    y = MIDDLE + ((y - MIDDLE) / distance) * kept;
  } else {
    const dy = Math.min(0, y - BEND);
    const distance = Math.hypot(x - lineX, dy);
    if (distance > free) {
      x = lineX + ((x - lineX) / distance) * free;
      if (dy < 0) y = BEND + (dy / distance) * free;
    }
  }

  const top = surfaceAt(liquid, x) + bubble.size * 0.35;
  if (y <= top) {
    y = top;
    up += seconds;
  }
  return { ...bubble, x, y, age, up };
}

/** What is to be seen of a bubble: how big it is, and how strong. */
export function lookOf(bubble: Bubble): [radius: number, strength: number] {
  if (bubble.age <= 0) return [0, 0];
  const grown = Math.min(1, bubble.age / 0.9);
  const popped = Math.max(0, (bubble.up - POPPING) / (POPPED - POPPING));
  return [
    bubble.size * (1 - (1 - grown) ** 3) * (1 + 0.55 * popped),
    bubble.strength * (1 - popped) ** 2,
  ];
}
