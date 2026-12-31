import { type Look, type Scene, type Stop, scenes, type Who } from "../../content/story";

/** The room of a scene, in points, see `content/story.ts`. */
const WIDTH = 1280;
/** How long it takes to get to the next place in a scene, and to look at something else. */
const [WAY, TURN] = [0.13, 0.2];
/** From one record to the next. */
const STEP = 0.045;
/** The header, which stays at the top. */
const TOP = 56;
/** How far somebody has to scroll before both leave the text at the top, so that a touch is not enough. */
const LEAVE = 40;
const crew: Who[] = ["claude", "you"];
/** Behind Claude there is light in the colours of the logo, and behind Robin in their own. */
const lights = {
  claude: ["#d97757", "#f43f5e", "#fbbf24"],
  you: ["#1d4ed8", "#8b5cf6", "#34d399"],
} satisfies Record<Who, string[]>;

/** What flies when they meet: sparks in the colours of the logo, or the shapes that are on the pages they have just finished. */
const confetti = {
  sparks: ["#8b5cf6", "#f43f5e", "#fbbf24", "#34d399"],
  shapes: ["#c23524", "#fbd07e", "#e2905c", "#2443a6", "#f8a92f"],
};
/** How long it takes until their hands touch. */
const CLAP = 190;

interface Point {
  x: number;
  y: number;
}

interface Spark extends Point {
  dx: number;
  dy: number;
  life: number;
  colour: string;
  /** A dot, or one of the shapes, with how it is turned. */
  shape?: number;
  turn: number;
}

const within = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** From one place to another in a bow that opens upwards, or sideways where the way goes straight down. */
function bow(a: Point, b: Point, t: number, height: number): Point {
  const lift = Math.sin(Math.PI * t) * height;
  const isSteep = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
  return { x: mix(a.x, b.x, t) + (isSteep ? lift : 0), y: mix(a.y, b.y, t) - (isSteep ? 0 : lift) };
}

interface Shown {
  scene: Scene;
  root: HTMLElement;
  pinned: HTMLElement;
  stage: HTMLElement;
  room: HTMLElement;
  lines: HTMLElement[];
  cards: HTMLElement[];
  holes: HTMLElement[];
  pushed: HTMLElement[];
  timed: { element: HTMLElement; at: number }[];
  /** Where the page is scrolled to when the scene stops, and when it goes on. */
  start: number;
  end: number;
  /** How far it is, a little behind the finger. */
  at: number;
  drawn: number;
  hasMet: boolean;
  /** Where the stage is in the window as long as the scene stands still. Nothing is measured while somebody scrolls. */
  box: { left: number; top: number; width: number; height: number };
}

type Seat = "from" | "to";

interface Flyer extends Point {
  who: Who;
  element: HTMLElement;
  says: HTMLElement;
  /** How wide its words are. */
  wide: number;
  size: number;
  /** The line of text it is in. There, the face of that text is shown, which moves with the page by itself. */
  seat?: Seat;
  landing?: Animation;
  tail: (Point & { time: number })[];
}

export function startFlight(story: HTMLElement) {
  const canvas = story.querySelector("canvas");
  const pen = canvas?.getContext("2d");
  if (!canvas || !pen) return;
  const find = (root: Element, what: string) => [...root.querySelectorAll<HTMLElement>(what)];

  const all = find(story, "[data-scene]").flatMap((root): Shown[] => {
    const scene = scenes[Number(root.dataset.scene)];
    const [stage] = find(root, "[data-stage]");
    const [room] = find(root, "[data-room]");
    const [pinned] = find(root, "[data-pinned]");
    if (!scene || !stage || !room || !pinned) return [];
    const timed = find(root, "[data-from]").map((element) => ({
      element,
      at: Number(element.dataset.from),
    }));
    const parts = {
      lines: find(root, "[data-line]"),
      cards: find(root, "[data-card]"),
      holes: find(root, "[data-hole]"),
      pushed: find(root, "[data-pushed]"),
    };
    const box = { left: 0, top: 0, width: 1, height: 1 };
    const place = { start: 0, end: 0, at: 0, drawn: -1, hasMet: false, box };
    return [{ scene, root, pinned, stage, room, timed, ...parts, ...place }];
  });
  const flyers = crew.flatMap((who): Flyer[] => {
    const [element] = find(story, `[data-flyer="${who}"]`);
    const says = element?.querySelector<HTMLElement>(".says");
    return element && says ? [{ who, element, says, wide: 0, size: 1, x: 0, y: 0, tail: [] }] : [];
  });
  /** Where they come from, and where they rest in the end: a place in a line of text above and below the story. */
  const seats = (who: Who) => find(document.documentElement, `[data-seat="${who}"]`);
  const seatOf = (who: Who, seat: Seat) => seats(who)[seat === "from" ? 0 : 1];
  const last = all.at(-1);
  if (!last || crew.some((who) => !seatOf(who, "to"))) return;
  story.dataset.flies = "";

  /** The middle of each seat on the page, and how large it is. */
  const places = {} as Record<Who, Record<Seat, Point & { size: number }>>;
  /** Where the page is scrolled to when both arrive in the text below. */
  let rest = 0;
  /** How large a face is, in pixels. */
  let own = 1;
  function measure() {
    const down = scrollY;
    for (const each of all) {
      const { top, height } = each.root.getBoundingClientRect();
      each.start = top + down - TOP;
      each.end = each.start + height - (innerHeight - TOP);
      each.drawn = -1;
      const box = each.stage.getBoundingClientRect();
      const { top: above } = each.pinned.getBoundingClientRect();
      const { clientWidth: width, clientHeight } = each.stage;
      const left = box.left + each.stage.clientLeft;
      each.box = {
        ...{ left, top: box.top - above + TOP + each.stage.clientTop },
        ...{ width, height: clientHeight },
      };
    }
    for (const { who, landing, element } of flyers) {
      landing?.finish();
      own = Number.parseFloat(getComputedStyle(element).fontSize);
      const [above, below] = (["from", "to"] as const).map((seat) => {
        const { x, y, size } = middleOf(seatOf(who, seat));
        return { x, y: y + down, size };
      });
      if (above && below) places[who] = { from: above, to: below };
    }
    rest = places.you.to.y - innerHeight * 0.55;
    const sharp = Math.min(2, devicePixelRatio);
    const [width, height] = [Math.round(innerWidth * sharp), Math.round(innerHeight * sharp)];
    // Another size empties it, and takes time.
    if (canvas && (canvas.width !== width || canvas.height !== height)) {
      [canvas.width, canvas.height] = [width, height];
      pen?.setTransform(sharp, 0, 0, sharp, 0, 0);
    }
    wake();
  }

  function middleOf(element: HTMLElement | undefined) {
    const box = element?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0, size: 1 };
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, size: box.height };
  }

  /** What there is to see, and from how near. */
  function look({ scene: { looks }, box: { width, height } }: Shown, at: number) {
    // On a phone, a little nearer, or nobody could read it.
    const near = width < 520 ? 1.32 : 1;
    const fit = ({ x, y, w, h }: Look) => ({
      x,
      y,
      scale: Math.min(width / w, height / h) * (w < WIDTH ? near : 1),
    });
    let now = fit(looks[0] as Look);
    for (const next of looks.slice(1)) {
      const t = ease(within((at - next.at + TURN) / TURN));
      const then = fit(next);
      now = {
        x: mix(now.x, then.x, t),
        y: mix(now.y, then.y, t),
        scale: mix(now.scale, then.scale, t),
      };
    }
    return {
      scale: now.scale,
      x: width / 2 - now.x * now.scale,
      y: height / 2 - now.y * now.scale,
    };
  }

  function placeOfCard({ scene }: Shown, index: number, at: number) {
    const card = scene.cards?.[index];
    if (!card) return { x: 0, y: 0, w: 0, held: 0 };
    const t = ease(within((at - card.from) / (card.to - card.from)));
    const { x, y } = bow(card, { x: card.toX, y: card.toY }, t, 60);
    return { x, y, w: card.w, held: Math.sin(Math.PI * t) };
  }

  /** In points of the scene. */
  function placeOf(shown: Shown, stop: Stop, at: number): Point {
    if (typeof stop.along === "number") {
      const { x, y, w } = placeOfCard(shown, stop.along, at);
      return { x: Math.min(WIDTH - 24, x + w - 22), y: y + 6 };
    }
    const { words, things } = shown.scene;
    if (stop.along === "records") {
      // From the end of one record to the end of the next.
      const all = things.flatMap(({ shots = [] }) => shots.flatMap(({ records = [] }) => records));
      const next = all.findLastIndex((record) => at >= record.at - STEP);
      const end = ({ x, y, w, h }: Look) => ({ x: x + w - 6, y: y + h - 2 });
      const [before, now] = [all[Math.max(0, next - 1)], all[Math.max(0, next)]];
      if (!before || !now) return stop;
      const [a, b, t] = [end(before), end(now), ease(within((at - now.at + STEP) / STEP))];
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
    }
    if (stop.along !== "words" || !words) return stop;
    const done = within((at - words.from) / (words.to - words.from)) * words.lines.length;
    const line = words.lines[Math.min(words.lines.length - 1, Math.floor(done))];
    if (!line) return stop;
    const [x, y, w, h] = line;
    // Below the line, so that it can be read.
    return { x: x + w * (done === words.lines.length ? 1 : done % 1), y: y + h + 8 };
  }

  /** Where somebody is in a scene, in pixels of the window, and what they say. */
  function stand(shown: Shown, who: Who, at: number) {
    const stops = shown.scene.stops[who];
    const next = stops.findLastIndex((stop) => at >= stop.at - (stop.at ? WAY : 0));
    const stop = stops[Math.max(0, next)] as Stop;
    const t = stop.at ? within((at - stop.at + WAY) / WAY) : 1;
    const before = stops[next - 1];
    const goal = placeOf(shown, stop, at);
    const point = before && t < 1 ? bow(placeOf(shown, before, at), goal, ease(t), 50) : goal;
    const { box } = shown;
    const view = look(shown, at);
    return {
      x: inside(box.left + view.x + point.x * view.scale),
      y: box.top + view.y + point.y * view.scale,
      says: t === 1 ? stop.says : undefined,
      isLeft: stop.isLeft,
      lift: Math.sin(Math.PI * t),
    };
  }

  function draw(shown: Shown) {
    const { scene, at, room, lines, cards, holes, pushed, timed, box } = shown;
    if (Math.abs(at - shown.drawn) < 0.0002) return;
    shown.drawn = at;
    const view = look(shown, at);
    room.style.transform = `translate(${view.x}px, ${view.y}px) scale(${(view.scale * WIDTH) / box.width})`;
    for (const { element, at: from } of timed) element.toggleAttribute("data-now", at >= from);
    if (scene.words) {
      const { from, to } = scene.words;
      const done = within((at - from) / (to - from)) * lines.length;
      for (const [index, line] of lines.entries()) {
        line.style.transform = `scaleX(${1 - within(done - index)})`;
      }
    }
    for (const [index, card] of cards.entries()) {
      const { x, y, held } = placeOfCard(shown, index, at);
      const { x: fromX, y: fromY } = scene.cards?.[index] ?? { x: 0, y: 0 };
      const unit = box.width / WIDTH;
      card.style.transform = `translate(${(x - fromX) * unit}px, ${(y - fromY) * unit}px) rotate(${held * 5}deg) scale(${1 + held * 0.06})`;
      card.style.boxShadow = held
        ? `0 ${held * 14}px ${held * 28}px rgb(0 0 0 / ${held * 0.28})`
        : "";
      holes[index]?.toggleAttribute("data-now", x !== fromX);
    }
    const arriving = scene.cards?.find(({ makesRoom }) => makesRoom);
    for (const column of pushed) {
      const t = arriving ? ease(within((at - arriving.to + 0.16) / 0.12)) : 0;
      column.style.transform = `translateY(${((t * (arriving?.h ?? 0)) / WIDTH) * box.width}px)`;
    }
  }

  /** Nobody is cut off by the edge of a phone. */
  const inside = (x: number) => Math.max(30, Math.min(innerWidth - 30, x));

  /**
   * Where somebody has to be at this moment, in the window: in a scene, or on the way to the next one, which takes as long as the scrolling.
   * Nothing here follows something that is scrolling at the same time, or it would always be a little behind and tremble.
   */
  function aim(who: Who) {
    const down = scrollY;
    const next = all.findIndex(({ end }) => down < end);
    const scene = all[next];
    if (scene && down >= scene.start) return stand(scene, who, scene.at);
    const before = next === -1 ? last : all[next - 1];
    const begin = before ? before.end : LEAVE;
    const t = within((down - begin) / ((scene ? scene.start : rest) - begin));
    const { from, to } = places[who];
    const a = before ? stand(before, who, 1) : { x: from.x, y: from.y - LEAVE };
    const b = scene ? stand(scene, who, 0) : { x: to.x, y: to.y - rest };
    const side = who === "you" ? -1 : 1;
    const wide = Math.min(180, innerWidth * 0.16);
    const point = bow(a, b, t, wide * side);
    // Nobody leaves the window on the way.
    return {
      x: inside(point.x),
      y: Math.max(TOP + 36, Math.min(innerHeight - 36, point.y)),
      says: undefined,
      isLeft: false,
      lift: Math.sin(Math.PI * t),
    };
  }

  /** The text they belong into at this moment, if any. A little scrolling back and forth changes nothing. */
  function seatNow({ seat }: Flyer): Seat | undefined {
    if (scrollY < (seat === "from" ? LEAVE : 4)) return "from";
    return scrollY >= rest - (seat === "to" ? LEAVE : 0) ? "to" : undefined;
  }

  /** From here on, the face in the text flies the rest of the way, and so it moves with the page. */
  function land(flyer: Flyer, seat: Seat) {
    const place = seatOf(flyer.who, seat);
    if (!place) return;
    const { x, y, size } = middleOf(place);
    const away = Math.hypot(flyer.x - x, flyer.y - y);
    place.removeAttribute("data-away");
    if (isFirst || away > innerHeight * 1.5) return;
    const way = `translate(${flyer.x - x}px, ${flyer.y - y}px) scale(${(flyer.size * own) / size})`;
    flyer.landing = place.animate([{ transform: way }, { transform: "none" }], {
      duration: Math.min(900, 420 + away * 0.8),
      easing: "cubic-bezier(0.3, 1.18, 0.5, 1)",
    });
  }

  /** And back, from wherever it is just now. */
  function leave(flyer: Flyer, seat: Seat) {
    const place = seatOf(flyer.who, seat);
    const { x, y, size } = middleOf(place);
    [flyer.x, flyer.y, flyer.size] = [x, y, size / own];
    flyer.landing?.cancel();
    flyer.landing = undefined;
    place?.setAttribute("data-away", "");
  }

  let sparks: Spark[] = [];
  /** Both have done it, and give each other a high five. */
  function meet() {
    const [a, b] = flyers;
    if (!a || !b) return;
    for (const shown of all) {
      const { at, end, scene } = shown;
      if (!scene.meets) continue;
      const isTime = at > scene.meets.at && scrollY < end + 40;
      if (at < scene.meets.at - 0.1) shown.hasMet = false;
      if (!isTime || shown.hasMet || Math.hypot(a.x - b.x, a.y - b.y) > own * 2.4) continue;
      shown.hasMet = true;
      const kind = scene.meets.with;
      clap(a, b);
      clap(b, a);
      setTimeout(() => {
        burst({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, kind);
        wake();
      }, CLAP);
    }
  }

  /** Takes a run-up, hits the other one and bounces back. */
  function clap(who: Flyer, other: Flyer) {
    const way = Math.sign(other.x - who.x) || 1;
    // The words stay where they are.
    who.element
      .querySelector(".face")
      ?.animate(
        [
          { transform: "none" },
          { transform: `translateX(${-way * 34}%) rotate(${-way * 14}deg)`, offset: 0.2 },
          { transform: `translateX(${way * 26}%) rotate(${way * 12}deg) scale(1.12)`, offset: 0.4 },
          { transform: `translateX(${-way * 12}%) scale(0.96)`, offset: 0.66 },
          { transform: "none" },
        ],
        { duration: CLAP / 0.4, easing: "ease-in-out" },
      );
  }

  function burst(from: Point, kind: keyof typeof confetti) {
    const colours = confetti[kind];
    const isShape = kind === "shapes";
    sparks = Array.from({ length: 36 }, (_, index) => {
      const way = (index / 36) * Math.PI * 2;
      const speed = 130 + ((index * 53) % 190);
      return {
        ...{ x: from.x, y: from.y },
        dx: Math.cos(way) * speed,
        dy: Math.sin(way) * speed - (isShape ? 150 : 90),
        life: 1,
        colour: colours[index % colours.length] ?? "",
        ...(isShape && { shape: index % 4 }),
        turn: way,
      };
    });
  }

  /** A quarter of a circle, a ring, half a circle or a square, as on the pages. */
  function drawShape(pen: CanvasRenderingContext2D, { x, y, shape, turn, life }: Spark) {
    const size = 7 + life * 5;
    pen.save();
    pen.translate(x, y);
    pen.rotate(turn);
    pen.beginPath();
    if (shape === 0) {
      pen.moveTo(-size / 2, -size / 2);
      pen.arc(-size / 2, -size / 2, size * 1.2, 0, Math.PI / 2);
    } else if (shape === 1) {
      pen.arc(0, 0, size / 2, 0, Math.PI * 2);
      pen.lineWidth = size / 3.5;
      pen.stroke();
    } else if (shape === 2) pen.arc(0, 0, size * 0.7, 0, Math.PI);
    else pen.rect(-size / 2, -size / 2, size, size);
    if (shape !== 1) pen.fill();
    pen.restore();
  }

  let isBlank = true;
  function paint(time: number, passed: number) {
    const isEmpty = !sparks.length && flyers.every(({ tail }) => !tail.length);
    if (!pen || (isEmpty && isBlank)) return;
    isBlank = isEmpty;
    pen.clearRect(0, 0, innerWidth, innerHeight);
    pen.lineCap = "round";
    for (const { who, tail } of flyers) {
      while (tail[0] && time - tail[0].time > 520) tail.shift();
      for (let index = 1; index < tail.length; index++) {
        const [a, b] = [tail[index - 1], tail[index]];
        if (!a || !b) continue;
        const young = 1 - (time - b.time) / 520;
        const colours = lights[who];
        pen.strokeStyle = colours[Math.min(2, Math.floor((1 - young) * 3))] ?? "";
        pen.lineWidth = young * 15;
        pen.beginPath();
        pen.moveTo(a.x, a.y);
        pen.lineTo(b.x, b.y);
        pen.stroke();
      }
    }
    for (const spark of sparks) {
      spark.x += spark.dx * passed;
      spark.y += spark.dy * passed;
      spark.dy += 420 * passed;
      // Paper falls more slowly than sparks go out.
      spark.life -= passed * (spark.shape === undefined ? 1.1 : 0.75);
      spark.turn += passed * (spark.dx > 0 ? 5 : -5);
      pen.globalAlpha = Math.min(1, Math.max(0, spark.life * 1.5));
      pen.fillStyle = spark.colour;
      pen.strokeStyle = spark.colour;
      if (spark.shape !== undefined) {
        drawShape(pen, spark);
        continue;
      }
      pen.beginPath();
      pen.arc(spark.x, spark.y, 2 + spark.life * 3, 0, Math.PI * 2);
      pen.fill();
    }
    pen.globalAlpha = 1;
    sparks = sparks.filter(({ life }) => life > 0);
  }

  let running = 0;
  let before = 0;
  let isFirst = true;
  function wake() {
    if (running) return;
    before = performance.now();
    running = requestAnimationFrame(step);
  }

  function step(time: number) {
    const passed = Math.min(0.05, Math.max(0.001, (time - before) / 1000));
    before = time;
    let isMoving = false;
    for (const shown of all) {
      const goal = within((scrollY - shown.start) / (shown.end - shown.start));
      const isNear =
        scrollY > shown.start - innerHeight * 1.5 && scrollY < shown.end + innerHeight * 1.5;
      const left = goal - shown.at;
      shown.at =
        isNear && !isFirst && Math.abs(left) > 0.0005
          ? shown.at + left * (1 - Math.exp(-passed * 11))
          : goal;
      if (shown.at !== goal) isMoving = true;
      draw(shown);
    }
    for (const flyer of flyers) {
      const { who, element, says, tail } = flyer;
      const share = isFirst ? 1 : 1 - Math.exp(-passed * 13);
      const seat = seatNow(flyer);
      if (isFirst) for (const each of ["from", "to"] as const) leave(flyer, each);
      if (seat !== flyer.seat || isFirst) {
        if (flyer.seat) leave(flyer, flyer.seat);
        if (seat) land(flyer, seat);
        flyer.seat = seat;
        element.toggleAttribute("data-rests", seat !== undefined);
      }
      if (seat) {
        if (flyer.landing?.playState === "running") {
          tail.push({ ...middleOf(seatOf(who, seat)), time });
          isMoving = true;
        }
        if (tail.length) isMoving = true;
        continue;
      }
      const goal = aim(who);
      const [dx, dy] = [(goal.x - flyer.x) * share, (goal.y - flyer.y) * share];
      flyer.x += dx;
      flyer.y += dy;
      flyer.size = mix(flyer.size, 1 + goal.lift * 0.22, share);
      if (Math.hypot(dx, dy) / passed > 60) tail.push({ x: flyer.x, y: flyer.y, time });
      const tilt = Math.max(-22, Math.min(22, (dx / passed) * 0.018));
      element.style.transform = `translate(${flyer.x}px, ${flyer.y}px) rotate(${tilt}deg) scale(${flyer.size})`;
      if (goal.says && says.textContent !== goal.says) {
        says.textContent = goal.says;
        flyer.wide = says.offsetWidth;
      }
      const { wide } = flyer;
      element.toggleAttribute("data-says", goal.says !== undefined);
      element.toggleAttribute("data-left", goal.isLeft || flyer.x + wide + own > innerWidth);
      // On a phone, the words are below the face, as far in the middle of it as the edge allows.
      const over = Math.max(8, Math.min(innerWidth - wide - 8, flyer.x - wide / 2)) - flyer.x;
      element.style.setProperty("--over", `${over}px`);
      const isThere = Math.hypot(goal.x - flyer.x, goal.y - flyer.y) < 0.4;
      if (!isThere || tail.length) isMoving = true;
    }
    meet();
    paint(time, passed);
    isFirst = false;
    running = isMoving || sparks.length ? requestAnimationFrame(step) : 0;
  }

  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", measure);
  // Whatever above it gets another height moves all of it.
  new ResizeObserver(measure).observe(document.body);
  document.fonts.ready.then(measure);
}
