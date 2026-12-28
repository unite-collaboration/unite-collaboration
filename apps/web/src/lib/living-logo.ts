import { BUBBLES, createLiquid, type Liquid, lookOf, push, step, tap, touch } from "./liquid";
import { FRAGMENT, SHOWN, VERTEX } from "./liquid-shader";

/** Sharper than this nobody can see, but every pixel costs. */
const DENSEST = 3;

function build(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : undefined;
}

/** Returns what draws the logo on the canvas, or nothing if this device cannot do it easily. */
export function createPainter(canvas: HTMLCanvasElement) {
  // Without a graphics chip it would keep the processor busy.
  const gl = canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true, antialias: false });
  const program = gl && build(gl);
  if (!gl || !program) return;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // One triangle that is larger than the canvas.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const size = at("size");
  const numbers = (["time", "life", "level", "sway", "swaySpeed", "rock"] as const).map(
    (name) => [name, at(name)] as const,
  );
  const finger = at("finger");
  const bubbles = at("bubbles");
  const packed = new Float32Array(BUBBLES * 4);

  return (liquid: Liquid) => {
    const pixels = Math.round(canvas.offsetWidth * Math.min(DENSEST, window.devicePixelRatio));
    if (canvas.width !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
      gl.viewport(0, 0, pixels, pixels);
    }
    gl.uniform1f(size, pixels);
    for (const [name, place] of numbers) gl.uniform1f(place, liquid[name]);
    const { x, y, dragX, dragY } = liquid.finger;
    gl.uniform4f(finger, x, y, dragX, dragY);
    liquid.bubbles.forEach((bubble, index) => {
      packed.set([bubble.x, bubble.y, ...lookOf(bubble)], index * 4);
    });
    gl.uniform4fv(bubbles, packed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** From the pixels of the page to the units of the liquid. */
const STIR = 0.8;
/** In pixels: how close the pointer has to be to stir the liquid. */
const NEAR = 220;
/** In degrees: how far the glass turns towards the pointer. */
const TURN = 16;

/**
 * Brings the logo to life. `onChange` says whether the canvas shows it, otherwise the still picture has to.
 * Returns how to stop it, or nothing if it cannot run here. `onFrame` can change the liquid before each picture.
 */
export function pour(
  canvas: HTMLCanvasElement,
  onChange: (alive: boolean) => void,
  onFrame?: (liquid: Liquid, seconds: number) => void,
) {
  const paint = createPainter(canvas);
  if (!paint) return;
  const liquid = createLiquid();
  const controller = new AbortController();
  const { signal } = controller;
  let frame = 0;
  let last = 0;
  let windowX = window.screenX;
  /** From the middle of the logo, in pixels, as long as there is a pointer. */
  let pointer: { x: number; y: number } | undefined;
  /** How far the glass is turned, from -1 to 1, and how much larger it is, from 0 to 1. */
  const pose = { x: 0, y: 0, size: 0 };

  function place(event: PointerEvent) {
    // Not of the canvas, which turns.
    const box = (canvas.parentElement ?? canvas).getBoundingClientRect();
    pointer = {
      x: event.clientX - box.x - box.width / 2,
      y: event.clientY - box.y - box.height / 2,
    };
    const scale = SHOWN / canvas.offsetWidth;
    return { ...pointer, scale, atX: 512 + pointer.x * scale, atY: 512 + pointer.y * scale };
  }

  function turn(seconds: number) {
    const nearness = pointer ? Math.max(0, 1 - Math.hypot(pointer.x, pointer.y) / NEAR) : 0;
    const strength = Math.min(1, nearness * 1.6);
    const reach = canvas.offsetWidth / 2;
    const wanted = {
      x: strength * Math.max(-1, Math.min(1, (pointer?.x ?? 0) / reach)),
      y: strength * Math.max(-1, Math.min(1, (pointer?.y ?? 0) / reach)),
      size: strength,
    };
    const nearer = 1 - Math.exp(-9 * seconds);
    for (const name of ["x", "y", "size"] as const)
      pose[name] += (wanted[name] - pose[name]) * nearer;
    const isStill = Math.abs(pose.x) + Math.abs(pose.y) + pose.size < 0.002;
    // Without a transform it is as crisp as it can be.
    canvas.style.transform = isStill
      ? ""
      : `perspective(420px) rotateX(${-pose.y * TURN}deg) rotateY(${pose.x * TURN}deg) scale(${1 + 0.06 * pose.size})`;
  }

  // The browser does not ask for frames while the tab is hidden, so it rests by itself.
  const next = (now: number) => {
    frame = requestAnimationFrame(next);
    // Sixty times a second is enough, also on faster displays.
    if (now - last < 12) return;
    // After a pause it goes on where it was.
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Whoever moves the window moves the glass.
    push(liquid, (window.screenX - windowX) * STIR);
    onFrame?.(liquid, seconds);
    windowX = window.screenX;
    step(liquid, seconds / 2, Boolean(pointer));
    step(liquid, seconds / 2, Boolean(pointer));
    turn(seconds);
    paint(liquid);
  };

  window.addEventListener(
    "pointermove",
    (event) => {
      const { x, y, atX, atY, scale } = place(event);
      push(liquid, -event.movementX * STIR * Math.max(0, 1 - Math.hypot(x, y) / NEAR));
      touch(liquid, atX, atY, event.movementX * scale, event.movementY * scale);
    },
    { signal, passive: true },
  );
  window.addEventListener(
    "pointerdown",
    (event) => {
      const { atX, atY } = place(event);
      tap(liquid, atX, atY);
    },
    { signal, passive: true },
  );
  const leave = () => {
    pointer = undefined;
  };
  document.documentElement.addEventListener("pointerleave", leave, { signal });
  // A finger on a screen is gone when it is lifted, a mouse is not.
  window.addEventListener(
    "pointerup",
    (event) => {
      if (event.pointerType !== "mouse") leave();
    },
    { signal },
  );
  window.addEventListener("pointercancel", leave, { signal });
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      stop();
      onChange(false);
    },
    { signal },
  );

  function stop() {
    cancelAnimationFrame(frame);
    controller.abort();
    canvas.style.transform = "";
  }

  onFrame?.(liquid, 0);
  if (liquid.filled !== undefined) step(liquid, 0, false);
  paint(liquid);
  onChange(true);
  frame = requestAnimationFrame((now) => {
    last = now;
    next(now);
  });
  return stop;
}
