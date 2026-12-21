import { StyleSheet, View } from "react-native";

import { NudgesBell } from "@/features/nudges";
import { useCurrentUser } from "@/lib/auth/session";
import { Avatar, Menu, Text, space } from "@/ui";

import { greeting } from "../greeting";
import type { CategoryView } from "../store";

type Props = {
  view: CategoryView;
  onChangeView: (view: CategoryView) => void;
};

/**
 * The Plan's header (Figma 42:6303): avatar, greeting and name, the bell
 * (the Nudges page), and the ⋯ menu, which for now switches categories
 * between rings and bars (Q86). Assign, and Edit and Filter in the menu,
 * join it in the steps that build them (Q80).
 */
export function PlanHeader({ view, onChangeView }: Props) {
  const { data: me } = useCurrentUser();
  const name =
    [me?.first_name, me?.last_name].filter(Boolean).join(" ") ||
    me?.username ||
    "";
  return (
    <View style={styles.header}>
      <View style={styles.person}>
        <Avatar name={name || "You"} />
        <View accessible style={styles.text}>
          <Text variant="bodySmall" tone="secondary">
            {greeting()}
          </Text>
          {name ? (
            <Text variant="titleMedium" numberOfLines={1}>
              {name}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.actions}>
        <NudgesBell />
        <Menu
          accessibilityLabel="Plan options"
          sections={[
            {
              items: [
                view === "rings"
                  ? { id: "bars", title: "Show category progress as bars" }
                  : { id: "rings", title: "Show category progress as rings" },
              ],
            },
          ]}
          onSelect={(id) => {
            if (id === "rings" || id === "bars") onChangeView(id);
          }}
          testID="plan-menu"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    gap: space[3],
    alignItems: "center",
    justifyContent: "space-between",
  },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2.5],
    flex: 1,
  },
  text: { flex: 1, gap: space[0.5] },
  actions: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
