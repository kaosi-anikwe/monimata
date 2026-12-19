/**
 * Placeholder landing route until the Plan tab is built (step 7).
 * In development builds it links to the design-system gallery and the
 * data-layer check.
 */
import type { paths } from "@monimata/shared-types";
import { Link } from "expo-router";
import { StyleSheet, View } from "react-native";

import { layout, space, Text } from "@/ui";

const healthRoute: keyof paths = "/health";

export default function Placeholder() {
  return (
    <View style={styles.screen}>
      <Text variant="title1">MoniMata 0.9.0</Text>
      <Text tone="secondary">
        Rebuild in progress · typed route {healthRoute}
      </Text>
      {__DEV__ && (
        <>
          <Link href="/dev/ui-gallery">
            <Text variant="headline" tone="brand">
              Open UI gallery
            </Text>
          </Link>
          <Link href="/dev/data">
            <Text variant="headline" tone="brand">
              Open data layer
            </Text>
          </Link>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[4],
    padding: layout.screenPadding,
  },
});
