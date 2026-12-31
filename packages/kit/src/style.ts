/** Numbers are points, and texts such as "50%" or "12mm" work as well. It is a part of what CSS knows. */
type Length = number | string;
type Edge = "Top" | "Right" | "Bottom" | "Left";
type Sides<Name extends string, Value> = {
  [K in `${Name}${Edge | "" | "Horizontal" | "Vertical"}`]?: Value;
};

export interface Style extends Sides<"margin", Length>, Sides<"padding", Length> {
  display?: "flex" | "none";
  position?: "relative" | "absolute";
  top?: Length;
  right?: Length;
  bottom?: Length;
  left?: Length;
  zIndex?: number;
  overflow?: "hidden";
  width?: Length;
  minWidth?: Length;
  maxWidth?: Length;
  height?: Length;
  minHeight?: Length;
  maxHeight?: Length;
  aspectRatio?: number;
  flex?: number;
  flexDirection?: "row" | "row-reverse" | "column" | "column-reverse";
  flexWrap?: "wrap" | "nowrap";
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: Length;
  gap?: Length;
  rowGap?: Length;
  columnGap?: Length;
  alignItems?: "flex-start" | "flex-end" | "center" | "stretch" | "baseline";
  alignSelf?: "auto" | "flex-start" | "flex-end" | "center" | "stretch" | "baseline";
  alignContent?:
    | "flex-start"
    | "flex-end"
    | "center"
    | "stretch"
    | "space-between"
    | "space-around";
  justifyContent?:
    | "flex-start"
    | "flex-end"
    | "center"
    | "space-between"
    | "space-around"
    | "space-evenly";
  backgroundColor?: string;
  color?: string;
  opacity?: number;
  borderWidth?: number;
  borderTopWidth?: number;
  borderRightWidth?: number;
  borderBottomWidth?: number;
  borderLeftWidth?: number;
  borderColor?: string;
  borderTopColor?: string;
  borderRightColor?: string;
  borderBottomColor?: string;
  borderLeftColor?: string;
  borderStyle?: "solid" | "dashed" | "dotted";
  borderRadius?: number;
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomLeftRadius?: number;
  borderBottomRightRadius?: number;
  /** One of the `fonts` of the design system. */
  fontFamily?: string;
  fontSize?: number;
  fontStyle?: "normal" | "italic";
  fontWeight?: number;
  letterSpacing?: number;
  lineHeight?: number;
  /** At most so many lines. What is longer is reported, never cut without a word. */
  maxLines?: number;
  textAlign?: "left" | "right" | "center" | "justify";
  textDecoration?: "none" | "underline" | "line-through";
  textDecorationColor?: string;
  textIndent?: number;
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  objectFit?: "contain" | "cover" | "fill" | "none" | "scale-down";
  objectPosition?: string;
  transform?: string;
  transformOrigin?: string;
}
