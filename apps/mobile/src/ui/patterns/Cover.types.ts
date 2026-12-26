// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";

export type CoverProps = {
  /** Shown while true. It neither fades in nor out: what's under it is hidden at once. */
  visible: boolean;
  children?: ReactNode;
  testID?: string;
};
