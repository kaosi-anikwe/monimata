// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  Children,
  isValidElement,
  useMemo,
  type FC,
  type ReactNode,
} from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "../theme/ThemeProvider";
import { sizes, type ColorTokens } from "../tokens";

/**
 * An icon from `@untitledui/icons`. Import each one from its own path
 * (`import { Home05 } from "@untitledui/icons/Home05"`) so only the icons in use
 * are bundled.
 */
export type UntitledIcon = FC<{ size?: number; color?: string }>;

export type IconProps = {
  icon: UntitledIcon;
  size?: keyof typeof sizes.icon;
  /** Semantic colour, from the text tones. Defaults to `primary`. */
  tone?: keyof ColorTokens["text"];
  /** Overrides `tone`, for icons on fills that have no text tone (button labels). */
  color?: string;
  /** Give a label only when the icon carries meaning on its own (icon-only buttons put it on the button). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

// Untitled UI icons are plain function components that return a DOM <svg>
// containing <path> elements (verified across the whole set). Rebuild that
// tree with react-native-svg; DOM-only props such as aria-hidden are dropped.
const SVG_PROPS = [
  "viewBox",
  "width",
  "height",
  "fill",
  "stroke",
  "strokeWidth",
  "strokeLinecap",
  "strokeLinejoin",
] as const;
const PATH_PROPS = [
  "d",
  "fill",
  "stroke",
  "strokeWidth",
  "strokeLinecap",
  "strokeLinejoin",
  "fillRule",
  "clipRule",
  "opacity",
] as const;

function pick(props: Record<string, unknown>, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const key of keys) if (props[key] !== undefined) out[key] = props[key];
  return out;
}

function toNativeSvg(element: unknown): ReactNode {
  if (!isValidElement(element) || element.type !== "svg") return null;
  const props = element.props as Record<string, unknown> & {
    children?: ReactNode;
  };
  const paths = Children.toArray(props.children).flatMap((child, index) => {
    if (!isValidElement(child) || child.type !== "path") return [];
    return [
      <Path
        key={index}
        {...pick(child.props as Record<string, unknown>, PATH_PROPS)}
      />,
    ];
  });
  return <Svg {...pick(props, SVG_PROPS)}>{paths}</Svg>;
}

export function Icon({
  icon,
  size = "md",
  tone = "primary",
  color: colorOverride,
  accessibilityLabel,
  style,
}: IconProps) {
  const { colors } = useTheme();
  const px = sizes.icon[size];
  const color = colorOverride ?? colors.text[tone];
  const svg = useMemo(
    () => toNativeSvg(icon({ size: px, color })),
    [icon, px, color],
  );
  const labelled = accessibilityLabel !== undefined;

  return (
    <View
      style={[{ width: px, height: px }, style]}
      accessible={labelled}
      accessibilityRole={labelled ? "image" : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={labelled ? "yes" : "no-hide-descendants"}
    >
      {svg}
    </View>
  );
}
