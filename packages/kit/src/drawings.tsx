import qrcode from "qrcode-generator";
import { G, Path, Svg } from "./elements.js";
import type { Style } from "./style.js";

/** Letters as bytes, which is what these codes are made of. */
const bytesOf = (text: string) => unescape(encodeURIComponent(text));

/** A code to scan, of up to about a thousand letters. */
export function QrCode({
  value,
  size,
  color = "#000000",
  background,
  style,
}: {
  value: string;
  size: number;
  color?: string;
  background?: string;
  style?: Style;
}) {
  if (!value) return null;
  const code = qrcode(0, "M");
  code.addData(bytesOf(value), "Byte");
  code.make();
  const count = code.getModuleCount();
  let d = "";
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (!code.isDark(row, column)) continue;
      let length = 1;
      while (column + length < count && code.isDark(row, column + length)) length++;
      // A little larger than needed, so that no thin white lines appear in between.
      d += `M${column} ${row}h${length + 0.02}v1.02h-${length + 0.02}z`;
      column += length;
    }
  }
  return (
    <Svg viewBox={`0 0 ${count} ${count}`} width={size} height={size} style={style ?? {}}>
      {background && (
        <Path d={`M-4 -4h${count + 8}v${count + 8}h-${count + 8}z`} fill={background} />
      )}
      <Path d={d} fill={color} />
    </Svg>
  );
}

const point = (angle: number, radius: number) => {
  const turn = (angle - 0.25) * 2 * Math.PI;
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return `${round(50 + radius * Math.cos(turn))} ${round(50 + radius * Math.sin(turn))}`;
};

/** A ring made of parts. What the numbers add up to is the whole ring, or `total` if it is more. */
export function Ring({
  values,
  colors,
  size,
  width = 14,
  track,
  total,
}: {
  values: number[];
  colors: string[];
  size: number;
  width?: number;
  track?: string;
  total?: number;
}) {
  const shown = values.map((value) => Math.max(0, value));
  const whole = Math.max(
    total ?? 0,
    shown.reduce((sum, value) => sum + value, 0),
  );
  const [outer, inner] = [48, 48 - width];
  const arc = (from: number, until: number) => {
    // A whole circle has no ends, so it is drawn a little less than that.
    const to = Math.min(until, from + 0.9999);
    const large = to - from > 0.5 ? 1 : 0;
    return `M${point(from, outer)}A${outer} ${outer} 0 ${large} 1 ${point(to, outer)}L${point(to, inner)}A${inner} ${inner} 0 ${large} 0 ${point(from, inner)}Z`;
  };
  let at = 0;
  return (
    <Svg viewBox="0 0 100 100" width={size} height={size}>
      {track && <Path d={arc(0, 1)} fill={track} />}
      <G>
        {whole > 0 &&
          shown.map((value, index) => {
            const from = at;
            at += value / whole;
            return value > 0 ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: they have an order and nothing else
              <Path
                key={index}
                d={arc(from, at)}
                fill={colors[index % colors.length] ?? "#000000"}
              />
            ) : null;
          })}
      </G>
    </Svg>
  );
}

/** The line and the area below it, for a chart of `width` by `height`. The values go from the bottom to the top. */
export function linePath(
  values: number[],
  width: number,
  height: number,
  max = Math.max(...values, 0),
  min = Math.min(...values, 0),
) {
  const span = max - min || 1;
  const round = (value: number) => Math.round(value * 100) / 100;
  const points = values.map((value, index) => ({
    x: round(values.length > 1 ? (index / (values.length - 1)) * width : width / 2),
    y: round(height - ((value - min) / span) * height),
  }));
  const line = points.map(({ x, y }, index) => `${index ? "L" : "M"}${x} ${y}`).join("");
  const [first, last] = [points[0], points.at(-1)];
  return {
    points,
    line,
    area: first && last ? `${line}L${last.x} ${height}L${first.x} ${height}Z` : "",
  };
}

/** A round number at or above the largest value, and the steps up to it, for the lines of a chart. */
export function scaleOf(values: number[], steps = 4) {
  const highest = Math.max(...values, 0);
  if (!(highest > 0)) return { max: 1, ticks: [0, 1] };
  const rough = highest / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map((each) => each * power).find((each) => each >= rough) ?? 10 * power;
  const count = Math.ceil(highest / step - 1e-9);
  const ticks = Array.from({ length: count + 1 }, (_, index) =>
    Number((index * step).toPrecision(12)),
  );
  return { max: ticks.at(-1) ?? 1, ticks };
}
