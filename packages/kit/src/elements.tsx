import { createElement, type ReactNode } from "react";
import type { Style } from "./style.js";

/*
 * All that can be on a page. A template describes with these what there is to see, and a program that it cannot reach draws it.
 * There is nothing else: no HTML, no addresses to load anything from, no files.
 */

export type PageSize =
  "A3" | "A4" | "A5" | "A6" | "LETTER" | "SLIDE" | { width: number; height: number };

export interface PageProps {
  /** `SLIDE` is 16:9. Sizes of your own are in millimetres. */
  size?: PageSize;
  orientation?: "portrait" | "landscape";
  style?: Style;
  /** All of it has to fit on this one page. If it does not, whoever fills it in is told what is too long. */
  single?: boolean;
  children?: ReactNode;
}
interface Flow {
  style?: Style;
  /** Shown again at the same place of every page it goes on to, such as a footer. */
  fixed?: boolean;
  /** Starts on a new page. */
  break?: boolean;
  /** Moves on to the next page if less than so many points are left below it. For headings. */
  ahead?: number;
  children?: ReactNode;
}
export interface BoxProps extends Flow {
  /** Never split over two pages. */
  together?: boolean;
}
export interface TextProps extends Flow {
  together?: boolean;
  /** Fewest lines that stay alone at the end of a page, and at the start of the next. */
  orphans?: number;
  widows?: number;
}
export interface ImageProps {
  /** An imported file (`import logo from "./logo.png"`) or the value of an `image` field. Nothing is drawn if it is empty. */
  src: string;
  style?: Style;
}

/** One page, or as many as it takes. */
export const Page = (props: PageProps) => createElement("page", { ...props });
/** Puts others below each other, or next to each other with `flexDirection: "row"`. */
export const Box = (props: BoxProps) => createElement("box", { ...props });
/** Next to each other. */
export const Row = ({ style, ...props }: BoxProps) =>
  createElement("box", { ...props, style: { flexDirection: "row", ...style } });
export const Text = (props: TextProps) => createElement("text", { ...props });
export const Image = (props: ImageProps) =>
  props.src ? createElement("image", { ...props }) : null;
/** `href` starts with `https://`, `mailto:` or `tel:`. Inside of a `Text`. */
export const Link = (props: { href: string; style?: Style; children?: ReactNode }) =>
  createElement("link", { ...props });
/** The number of each page, such as `format="Page {page} of {pages}"`. Put it where it belongs with `position: "absolute"`. */
export const PageNumber = (props: {
  format?: string;
  style?: Style /** Nothing if there is only one. */;
  unlessSingle?: boolean;
}) => createElement("pagenumber", { ...props });

interface Paint {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: "butt" | "round" | "square";
  strokeLinejoin?: "miter" | "round" | "bevel";
  strokeDasharray?: string;
  opacity?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  transform?: string;
}
/** A drawing. Use `Text` next to it for words. */
export const Svg = (props: {
  /** Fills its place and is cut off at the edges, instead of fitting into it. */
  cover?: boolean;
  viewBox: string;
  width?: number | string;
  height?: number | string;
  style?: Style;
  children?: ReactNode;
}) => createElement("svg", { ...props });
export const G = (props: Paint & { children?: ReactNode }) => createElement("g", { ...props });
export const Path = (props: Paint & { d: string }) => createElement("path", { ...props });
export const Rect = (
  props: Paint & {
    x?: number;
    y?: number;
    width: number;
    height: number;
    rx?: number;
    ry?: number;
  },
) => createElement("rect", { ...props });
export const Circle = (props: Paint & { cx: number; cy: number; r: number }) =>
  createElement("circle", { ...props });
export const Ellipse = (props: Paint & { cx: number; cy: number; rx: number; ry: number }) =>
  createElement("ellipse", { ...props });
export const Line = (props: Paint & { x1: number; y1: number; x2: number; y2: number }) =>
  createElement("line", { ...props });
export const Polygon = (props: Paint & { points: string }) =>
  createElement("polygon", { ...props });
export const Polyline = (props: Paint & { points: string }) =>
  createElement("polyline", { ...props });

/** Millimetres as points. */
export const mm = (value: number) => (value * 72) / 25.4;
