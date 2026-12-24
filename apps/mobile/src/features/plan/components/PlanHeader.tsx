import { Plus } from "@untitledui/icons/Plus";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { NudgesBell } from "@/features/nudges";
import { useCurrentUser } from "@/lib/auth/session";
import { Avatar, Button, Menu, Text, space, type MenuItem } from "@/ui";

import { useUndoRedo } from "../api/changes";
import { greeting } from "../greeting";
import type { CategoryView } from "../store";

type Props = {
  view: CategoryView;
  onChangeView: (view: CategoryView) => void;
  /** "+ Assign": opens the Assign sheet. */
  onAssign: () => void;
  /** Filter: opens Filter views. Left out in Spotlight. */
  onFilter?: () => void;
};

/**
 * The Plan's header (Figma 42:6303): avatar, greeting and first name, "+ Assign",
 * the bell (the Nudges page), and the ⋯ menu: undo and redo of this
 * session's changes, Recent moves, Edit plan and Filter
 * (7h), and rings or bars.
 */
export function PlanHeader({ view, onChangeView, onAssign, onFilter }: Props) {
  const router = useRouter();
  const { nextUndo, nextRedo, undo, redo, busy } = useUndoRedo();
  const history: MenuItem[] = [
    ...(nextUndo ? [{ id: "undo", title: "Undo", disabled: busy }] : []),
    ...(nextRedo ? [{ id: "redo", title: "Redo", disabled: busy }] : []),
    { id: "moves", title: "Recent moves" },
  ];
  const { data: me } = useCurrentUser();
  const fullName =
    [me?.first_name, me?.last_name].filter(Boolean).join(" ") ||
    me?.username ||
    "";
  const name = me?.first_name || me?.username || "";
  return (
    <View style={styles.header}>
      <View style={styles.person}>
        <Avatar name={fullName || "You"} />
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
        <Button
          label="Assign"
          icon={Plus}
          size="sm"
          variant="secondary"
          onPress={onAssign}
          testID="plan-assign"
        />
        <NudgesBell />
        <Menu
          accessibilityLabel="Plan options"
          sections={[
            {
              items: [
                { id: "edit", title: "Edit plan" },
                ...(onFilter ? [{ id: "filter", title: "Filter" }] : []),
              ],
            },
            { items: history },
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
            else if (id === "undo") undo();
            else if (id === "redo") redo();
            else if (id === "moves") router.push("/moves");
            else if (id === "edit") router.push("/edit-plan");
            else if (id === "filter") onFilter?.();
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
