import { type Look, type Scene, type Stop, scenes, type Who } from "../../content/story";

/** The room of a scene, in points, see `content/story.ts`. */
const WIDTH = 1280;
/** How long it takes to get to the next place in a scene, and to look at something else. */
const [WAY, TURN] = [0.13, 0.2];
/** The header, which stays at the top. */
const TOP = 56;
const crew: Who[] = ["claude", "you"];
/** Behind Claude there is light in the colours of the logo, and behind Robin in their own. */
const lights = {
  claude: ["#d97757", "#f43f5e", "#fbbf24"],
  you: ["#1d4ed8", "#8b5cf6", "#34d399"],
} satisfies Record<Who, string[]>;

interface Point {
  x: number;
  y: number;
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
  /** From points to the pixels of the stage. */
  scale: number;
  x: number;
  y: number;
}

interface Flyer extends Point {
  who: Who;
  element: HTMLElement;
  says: HTMLElement;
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
    if (!scene || !stage || !room) return [];
    const timed = find(root, "[data-from], [data-deed]").map((element) => ({
      element,
      at: Number(element.dataset.from ?? element.dataset.deed),
    }));
    const parts = {
      lines: find(root, "[data-line]"),
      cards: find(root, "[data-card]"),
      holes: find(root, "[data-hole]"),
      pushed: find(root, "[data-pushed]"),
    };
    const place = { start: 0, end: 0, at: 0, drawn: -1, scale: 1, x: 0, y: 0 };
    return [{ scene, root, stage, room, timed, ...parts, ...place }];
  });
  const flyers = crew.flatMap((who): Flyer[] => {
    const [element] = find(story, `[data-flyer="${who}"]`);
    const says = element?.querySelector<HTMLElement>(".says");
    return element && says ? [{ who, element, says, x: 0, y: 0, tail: [] }] : [];
  });
  /** Where they come from, and where they rest in the end: a place in a line of text above and below the story. */
  const seats = (who: Who) => find(document.documentElement, `[data-seat="${who}"]`);
  const [from, to] = [0, 1].map((at) =>
    Object.fromEntries(crew.map((who) => [who, seats(who)[at]])),
  ) as [Record<Who, HTMLElement | undefined>, Record<Who, HTMLElement | undefined>];
  const first = all[0];
  const last = all.at(-1);
  if (!first || !last || crew.some((who) => !from[who] || !to[who])) return;
  story.dataset.flies = "";

  let rest = 0;
  function measure() {
    const down = scrollY;
    for (const each of all) {
      const { top, height } = each.root.getBoundingClientRect();
      each.start = top + down - TOP;
      each.end = each.start + height - (innerHeight - TOP);
      each.drawn = -1;
    }
    rest = (to.you?.getBoundingClientRect().top ?? 0) + down - innerHeight * 0.55;
    const sharp = Math.min(2, devicePixelRatio);
    if (canvas) [canvas.width, canvas.height] = [innerWidth * sharp, innerHeight * sharp];
    pen?.setTransform(sharp, 0, 0, sharp, 0, 0);
    wake();
  }

  /** What there is to see, and from how near. */
  function look({ scene: { looks }, stage }: Shown, at: number) {
    const { clientWidth: width, clientHeight: height } = stage;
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
    const { words } = shown.scene;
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
    const box = shown.stage.getBoundingClientRect();
    const view = look(shown, at);
    return {
      x: inside(box.left + view.x + point.x * view.scale),
      y: box.top + view.y + point.y * view.scale,
      says: t === 1 ? stop.says : undefined,
      isLeft: stop.isLeft,
      lift: Math.sin(Math.PI * t),
    };
  }

  function sit(seat: HTMLElement | undefined) {
    const box = seat?.getBoundingClientRect();
    const [x, y] = box ? [box.left + box.width / 2, box.top + box.height / 2] : [0, 0];
    return { x, y, size: box?.height ?? 0, says: undefined, isLeft: false, lift: 0 };
  }

  function draw(shown: Shown) {
    const { scene, at, room, lines, cards, holes, pushed, timed, stage } = shown;
    if (Math.abs(at - shown.drawn) < 0.0002) return;
    shown.drawn = at;
    const view = look(shown, at);
    room.style.transform = `translate(${view.x}px, ${view.y}px) scale(${(view.scale * WIDTH) / stage.clientWidth})`;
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
      const unit = stage.clientWidth / WIDTH;
      card.style.transform = `translate(${(x - fromX) * unit}px, ${(y - fromY) * unit}px) rotate(${held * 5}deg) scale(${1 + held * 0.06})`;
      card.style.boxShadow = held
        ? `0 ${held * 14}px ${held * 28}px rgb(0 0 0 / ${held * 0.28})`
        : "";
      holes[index]?.toggleAttribute("data-now", x !== fromX);
    }
    const arriving = scene.cards?.find(({ makesRoom }) => makesRoom);
    for (const column of pushed) {
      const t = arriving ? ease(within((at - arriving.to + 0.16) / 0.12)) : 0;
      column.style.transform = `translateY(${((t * (arriving?.h ?? 0)) / WIDTH) * stage.clientWidth}px)`;
    }
  }

  /** Nobody is cut off by the edge of a phone. */
  const inside = (x: number) => Math.max(30, Math.min(innerWidth - 30, x));

  /** Where somebody has to be at this moment: in a scene, or on the way to the next one, which takes as long as the scrolling. */
  function aim(who: Who) {
    const down = scrollY;
    if (down <= 0) return { ...sit(from[who]), isSeated: true };
    if (down >= rest) return { ...sit(to[who]), isSeated: true };
    const next = all.findIndex(({ end }) => down < end);
    const scene = all[next];
    if (scene && down >= scene.start)
      return { ...stand(scene, who, scene.at), size: 0, isSeated: false };
    const before = next === -1 ? last : all[next - 1];
    const begin = before ? before.end : 0;
    const t = within((down - begin) / ((scene ? scene.start : rest) - begin));
    const a = before ? stand(before, who, 1) : sit(from[who]);
    const b = scene ? stand(scene, who, 0) : sit(to[who]);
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
      size: 0,
      isSeated: false,
    };
  }

  let sparks: (Point & { dx: number; dy: number; life: number; colour: string })[] = [];
  let hasMet = false;
  /** Both have done it, and touch. */
  function meet() {
    const met = last !== undefined && last.at > 0.95 && scrollY < last.end + 40;
    if (met && !hasMet) {
      const [a, b] = flyers;
      const at = a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
      const colours = ["#8b5cf6", "#f43f5e", "#fbbf24", "#34d399"];
      sparks = Array.from({ length: 36 }, (_, index) => {
        const way = (index / 36) * Math.PI * 2;
        const speed = 130 + ((index * 53) % 190);
        const colour = colours[index % 4] ?? "";
        return {
          ...at,
          dx: Math.cos(way) * speed,
          dy: Math.sin(way) * speed - 90,
          life: 1,
          colour,
        };
      });
    }
    if (met || (last?.at ?? 0) < 0.85) hasMet = met;
  }

  function paint(time: number, passed: number) {
    if (!pen) return;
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
      spark.life -= passed * 1.1;
      pen.globalAlpha = Math.max(0, spark.life);
      pen.fillStyle = spark.colour;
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
      const goal = aim(who);
      const share = isFirst ? 1 : 1 - Math.exp(-passed * 13);
      const [dx, dy] = [(goal.x - flyer.x) * share, (goal.y - flyer.y) * share];
      flyer.x += dx;
      flyer.y += dy;
      const isThere = Math.hypot(goal.x - flyer.x, goal.y - flyer.y) < 0.4;
      // In a line of text, the real one takes over, or the page would run away under it.
      const isAtRest = goal.isSeated && Math.hypot(goal.x - flyer.x, goal.y - flyer.y) < 6;
      const isAtStart = scrollY < rest;
      from[who]?.toggleAttribute("data-away", !(isAtRest && isAtStart));
      to[who]?.toggleAttribute("data-away", !(isAtRest && !isAtStart));
      element.toggleAttribute("data-rests", isAtRest);

      const speed = Math.hypot(dx, dy) / passed;
      if (speed > 60 && !isAtRest) tail.push({ x: flyer.x, y: flyer.y, time });
      const tilt = Math.max(-22, Math.min(22, (dx / passed) * 0.018));
      const own = element.offsetParent ? Number.parseFloat(getComputedStyle(element).fontSize) : 1;
      const size = (goal.size ? goal.size / own : 1) * (1 + goal.lift * 0.22);
      element.style.transform = `translate(${flyer.x}px, ${flyer.y}px) rotate(${tilt}deg) scale(${size})`;
      if (goal.says) says.textContent = goal.says;
      element.toggleAttribute("data-says", goal.says !== undefined);
      const wide = says.offsetWidth;
      const isLeft = goal.isLeft || flyer.x + wide + own > innerWidth;
      element.toggleAttribute("data-left", isLeft);
      // On a phone, the words are below the face, as far in the middle of it as the edge allows.
      const over = Math.max(8, Math.min(innerWidth - wide - 8, flyer.x - wide / 2)) - flyer.x;
      element.style.setProperty("--over", `${over}px`);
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
