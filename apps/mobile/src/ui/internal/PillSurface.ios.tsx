// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { StyleSheet } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../tokens";
import { FlatPill } from "./FlatPill";
import type { PillSurfaceProps } from "./PillSurface.types";

/**
 * iOS: a segmented control's track and chosen segment in liquid glass, the
 * chosen one tinted lime. Flat colour where there is no glass: before iOS 26,
 * and on the iOS 26 betas that lack its API and would crash drawing it.
 */
export function PillSurface({ part }: PillSurfaceProps) {
  const { colors, scheme } = useTheme();
  if (!isLiquidGlassAvailable() || !isGlassEffectAPIAvailable())
    return <FlatPill part={part} />;
  return (
    <GlassView
      glassEffectStyle="regular"
      colorScheme={scheme}
      tintColor={part === "selected" ? colors.accent.lime : undefined}
      style={[StyleSheet.absoluteFill, styles.pill]}
    />
  );
}

const styles = StyleSheet.create({ pill: { borderRadius: radius.full } });
