/**
 * Temporary shell check (rebuild step 3). It proves the native pieces work
 * together on both platforms: an @expo/ui control inside a Host, the bundled
 * Manrope font, and the shared API types. Replaced when the Plan tab is built.
 */
import { Host, Switch } from "@expo/ui";
import type { paths } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

const healthRoute: keyof paths = "/health";

export default function ShellCheck() {
  const [enabled, setEnabled] = useState(true);

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>MoniMata 0.9.0</Text>
      <Text style={styles.body}>Shell check · typed route {healthRoute}</Text>
      <Host matchContents seedColor="#2d6a2d">
        <Switch label="Native switch" value={enabled} onValueChange={setEnabled} />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, backgroundColor: "#f5f9f0" },
  title: { fontFamily: "Manrope-SemiBold", fontSize: 24, color: "#0d1f0d" },
  body: { fontFamily: "Manrope-Regular", fontSize: 14, color: "#3d5c3d" },
});
