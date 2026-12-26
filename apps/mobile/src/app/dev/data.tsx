// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Data-layer check (development builds only). */
import { Redirect } from "expo-router";

import { DataLayerScreen } from "@/features/dev-data/DataLayerScreen";

export default function DataLayerRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <DataLayerScreen />;
}
