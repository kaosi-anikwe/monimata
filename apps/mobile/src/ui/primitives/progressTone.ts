// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ColorTokens } from "../tokens";

/** `brand` is the lime-to-green gradient; the rest are solid status fills. */
export type ProgressTone = "brand" | "lime" | "positive" | "warning" | "danger";

export function progressColor(colors: ColorTokens, tone: ProgressTone): string {
  switch (tone) {
    case "brand":
      return colors.gradient.progress[1];
    case "lime":
      return colors.accent.lime;
    case "positive":
      return colors.status.positiveFill;
    case "warning":
      return colors.status.warningFill;
    case "danger":
      return colors.status.dangerFill;
  }
}

export const clamp01 = (value: number) =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
