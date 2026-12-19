/** Data-layer check (development builds only). */
import { Redirect } from "expo-router";

import { DataLayerScreen } from "@/features/dev-data/DataLayerScreen";

export default function DataLayerRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <DataLayerScreen />;
}
