import { BUBBLES, REACH } from "./liquid";

/** How many units the canvas is wide: 840 for the u, the rest for its shadow. See `living-logo.tsx`. */
export const SHOWN = 1155;

export const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

/** The mark as a formula. Every number here is measured from \`docs/brand/mark.png\`. */
export const FRAGMENT = `
precision highp float;

uniform float size;    // of the canvas, in pixels
uniform float time;
uniform float life;
uniform float level;
uniform float sway;
uniform float swaySpeed;
uniform float rock;
uniform vec4 finger;   // x, y, and how far it has pulled the liquid along
uniform vec4 bubbles[${BUBBLES}];  // x, y, radius, strength

const float MIDDLE = 512.0;
const float BEND = 256.0;
const float OUTSIDE = 163.84;
const float INSIDE = 150.0;
const vec2 LIGHT = vec2(-0.7071, -0.7071);

float glow(float x, float width) { return exp(-x * x / (width * width)); }

// Distance from the line in the middle of the tube, as a vector.
vec2 fromLine(vec2 p) {
  vec2 q = p - MIDDLE;
  if (q.y > 0.0) {
    float far = length(q);
    return far < 1.0 ? vec2(BEND) : q / far * (far - BEND);
  }
  return vec2(q.x - (q.x < 0.0 ? -BEND : BEND), min(0.0, q.y + BEND));
}

// Violet, rose, amber, emerald, as in \`docs/brand/README.md\`: "tone" goes from deep, over 0.5, to light.
vec3 toned(vec3 deep, vec3 plain, vec3 light, float tone) {
  return tone < 0.5 ? mix(deep, plain, tone * 2.0) : mix(plain, light, tone * 2.0 - 1.0);
}

vec3 colours(vec2 p, float tone) {
  p -= finger.zw * glow(length(p - finger.xy), ${REACH}.0);
  vec2 q = p - MIDDLE;
  bool below = q.y > 0.0;
  float outwards = (below ? length(q) : abs(q.x)) - BEND;
  // Not with atan, which some graphics chips get wrong exactly in the middle.
  float along = below ? BEND * acos(clamp(-q.x / length(q), -1.0, 1.0)) : (q.x < 0.0 ? q.y : 804.25 - q.y);

  // The colours move with the liquid, faster in the middle of the tube than at the glass, and swirl slowly.
  float middle = 1.0 - outwards * outwards / 22500.0;
  along += sway * (0.9 + 0.9 * middle);
  vec2 w = q * 0.0068;
  float turn = sin(w.x * 0.9 + w.y * 0.6 - time * 0.33);
  float swirl = sin(w.x * 1.1 - w.y * 0.8 + 0.8 * turn + time * 0.47);
  swirl += 0.6 * sin(w.x * 0.7 + w.y * 1.6 - 0.7 * turn - time * 0.61 + 2.0);
  along += life * swirl * 36.0;

  float rose = smoothstep(-22.0, 142.0, along + outwards * 0.5);
  float amber = smoothstep(295.0, 515.0, along + outwards * 0.62);
  float emerald = smoothstep(632.0, 830.0, along + outwards * 0.62);

  vec3 c = toned(vec3(102, 34, 255), vec3(125, 66, 255), vec3(145, 101, 255), tone);
  c = mix(c, toned(vec3(255, 3, 30), vec3(255, 32, 70), vec3(255, 74, 104), tone), rose);
  c = mix(c, toned(vec3(255, 160, 7), vec3(255, 174, 7), vec3(255, 190, 45), tone), amber);
  c = mix(c, toned(vec3(7, 190, 105), vec3(8, 208, 135), vec3(46, 216, 146), tone), emerald);
  // Fresh lime between amber and emerald, which would be a dull olive otherwise.
  c = mix(c, toned(vec3(150, 195, 6), vec3(172, 210, 10), vec3(188, 222, 40), tone), 2.4 * emerald * (1.0 - emerald));
  return c / 255.0;
}

// Puts a colour on top, premultiplied.
vec4 over(vec4 top, vec4 below) { return top + below * (1.0 - top.a); }

float spot(vec2 p, vec2 at, vec2 axes, float soft) {
  vec2 q = p - at;
  q = vec2(q.x - q.y, q.x + q.y) * 0.7071 / axes;
  float far = length(q);
  return 1.0 - smoothstep(1.0 - soft, 1.0 + soft, far);
}

void main() {
  float unit = ${SHOWN}.0 / size;
  vec2 p = vec2(gl_FragCoord.x, size - gl_FragCoord.y) * unit + (MIDDLE - ${SHOWN / 2});

  // The same as "drop-shadow-xl", which would be blurred anew for every frame.
  float below = length(fromLine(p - vec2(0.0, 59.0))) - OUTSIDE;
  vec4 colour = vec4(0.0, 0.0, 0.0, 0.1 * (1.0 - smoothstep(-80.0, 80.0, below)));

  vec2 off = fromLine(p);
  float far = length(off);
  float shape = clamp((OUTSIDE - far) / unit + 0.5, 0.0, 1.0);
  if (shape <= 0.0) {
    gl_FragColor = colour;
    return;
  }

  // Light on a tube, from the upper left.
  vec2 n = off / INSIDE;
  float facing = dot(off / max(far, 0.001), LIGHT);
  float lit = dot(vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))), vec3(-0.42, -0.42, 0.8));
  float tone = clamp((lit + 0.1) / 1.05 - 0.6 * length(n) * (1.0 - abs(facing)), 0.0, 1.0);
  tone *= 1.0 - 0.75 * smoothstep(112.0, 150.0, far) * smoothstep(-0.1, 0.5, facing);

  // Glass around it.
  float depth = clamp((OUTSIDE - far) / (OUTSIDE - INSIDE), 0.0, 1.0);
  float bright = smoothstep(-0.55, 0.75, facing);
  float tint = mix(mix(0.8, 0.62, smoothstep(0.0, 0.45, depth)), mix(0.3, 0.62, smoothstep(0.1, 0.45, depth)), bright);
  tint = mix(tint, 0.17, smoothstep(0.5, 0.9, depth));
  vec3 rim = mix(vec3(1.0), colours(p, 0.4) * 0.83, tint);
  float rimAlpha = mix(0.88, 0.6, smoothstep(0.1, 0.95, depth));

  // Inside: the liquid, its surface seen a little from above, and air.
  float side = p.x < MIDDLE ? -1.0 : 1.0;
  float dx = p.x - (MIDDLE + side * BEND);
  // While it is being filled, the surface is in the bend, where it reaches from glass to glass.
  float deep = clamp((level - MIDDLE + 90.0) / 80.0, 0.0, 1.0);
  float surface = level + mix(side, (p.x - MIDDLE) / BEND, deep) * sway + rock * dx * (1.0 - deep);
  surface += life * (1.6 + 0.022 * abs(swaySpeed)) * sin(mix(dx, p.x - MIDDLE, deep) * 0.045 + mix(side, 1.0, deep) * time * 4.1);
  surface += 0.8 * finger.w * glow(p.x - finger.x, 80.0) * glow(surface - finger.y, 160.0);
  float cap = min(0.0, surface - BEND);
  float reach = sqrt(max(1.0, INSIDE * INSIDE - cap * cap));
  if (surface > MIDDLE) {
    float down = surface - MIDDLE;
    float outer = sqrt(max(1.0, (BEND + INSIDE) * (BEND + INSIDE) - down * down));
    float inner = sqrt(max(0.0, (BEND - INSIDE) * (BEND - INSIDE) - down * down));
    reach = inner > 0.0 ? (outer - inner) * 0.5 : outer;
    dx = p.x - MIDDLE - (inner > 0.0 ? side * (outer + inner) * 0.5 : 0.0);
  }
  float round = 15.0 * sqrt(max(0.0, 1.0 - dx * dx / (reach * reach)));
  // The liquid climbs up the glass a little.
  float climb = 7.0 * smoothstep(0.72, 1.0, abs(dx) / reach);
  float front = p.y - (surface + round - climb);
  float back = p.y - (surface - round - climb);
  float soft = max(unit, 1.5);
  bool arm = p.y < MIDDLE || level > MIDDLE - 80.0;
  float liquid = arm ? smoothstep(-soft, soft, front) : 1.0;
  float wet = arm ? smoothstep(-soft, soft, back) : 1.0;

  vec3 body = colours(p, tone);
  if (arm) body = mix(body, vec3(1.0), (0.3 * glow(front, 5.0) + 0.1 * glow(front, 34.0)) * life);
  vec3 top = mix(colours(p, 1.0), vec3(1.0), 0.34 + 0.2 * smoothstep(-1.0, 1.0, -dx / reach));

  float edge = smoothstep(120.0, 150.0, far);
  vec3 airColour = mix(vec3(1.0), colours(p, 0.5), 0.42 + 0.2 * edge);
  float airAlpha = 0.34 + 0.22 * edge;

  vec4 inside = vec4(airColour, 1.0) * airAlpha;
  inside = mix(inside, vec4(top, 1.0) * 0.96, wet);
  inside = mix(inside, vec4(body, 1.0) * 0.977, liquid);

  for (int i = 0; i < ${BUBBLES}; i++) {
    vec4 b = bubbles[i];
    vec2 q = p - b.xy;
    float reached = length(q) - b.z;
    if (b.w <= 0.0 || reached > unit) continue;
    float disc = clamp(0.5 - reached / unit, 0.0, 1.0);
    float ring = smoothstep(-0.34 * b.z, -0.08 * b.z, reached);
    float spark = 1.0 - smoothstep(0.13, 0.28, length(q / b.z + vec2(0.34, 0.36)));
    float white = disc * b.w * max(0.3 + 0.42 * ring, 0.95 * spark);
    inside = over(vec4(white), inside);
  }

  // What the glass reflects stays where it is.
  float shade = smoothstep(-0.3, -0.72, facing) * smoothstep(133.0, 148.0, far);
  float streak = glow(far - 115.0, 14.0) * smoothstep(0.42, 0.98, facing);
  float gloss = max(0.5 * shade, 0.85 * streak);
  gloss = max(gloss, 0.97 * spot(p, vec2(198.0, 196.0), vec2(33.0, 25.5), 0.12));
  gloss = max(gloss, 0.97 * spot(p, vec2(710.0, 196.0), vec2(33.0, 25.5), 0.12));
  gloss = max(gloss, 0.98 * spot(p, vec2(627.0, 630.0), vec2(65.0, 27.0), 0.11));
  inside = over(vec4(gloss), inside);

  float within = clamp((INSIDE - far) / max(unit, 2.0) + 0.5, 0.0, 1.0);
  vec4 mark = mix(vec4(rim, 1.0) * rimAlpha, inside, within);
  // Seen through the glass the shadow would only make the air look dirty.
  gl_FragColor = over(mark * shape, colour * (1.0 - 0.8 * shape));
}
`;
