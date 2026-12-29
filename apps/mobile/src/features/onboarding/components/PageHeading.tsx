// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useReadOut } from "@/lib/a11y/useReadOut";
import { Text, type TextProps } from "@/ui";

/**
 * A page's title. Onboarding is one screen whose pages change in place, so a
 * screen reader is taken to the new page's title, or it would stay on the
 * button that led there. `current` is for pages that wait beside each other.
 */
export function PageHeading({
  current = true,
  ...props
}: Omit<TextProps, "ref" | "accessibilityRole"> & { current?: boolean }) {
  const ref = useReadOut(current ? "current" : null, { onArrival: true });
  return <Text ref={ref} accessibilityRole="header" {...props} />;
}
