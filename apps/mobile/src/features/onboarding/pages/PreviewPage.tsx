/**
 * "Here's your plan" (Figma 45:7730): the starter plan's groups and
 * categories, built from the answers. Signed out, "Looks good" goes on to
 * Create account; signed in (a Google or Apple account without a plan, or a
 * new account whose plan didn't save), it creates the plan.
 */
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { sizes, space, radius, Text, useTheme } from "@/ui";

import { createPlan } from "../api/plan";
import { FormMessage } from "../components/FormMessage";
import { QuestionPage } from "../components/QuestionPage";
import { Rise } from "../stage/enter";
import {
  editAnswers,
  goTo,
  replaceWith,
  setSaveError,
  useOnboarding,
} from "../store";

export function PreviewPage() {
  const { colors } = useTheme();
  const template = useOnboarding((state) => state.template);
  const saveError = useOnboarding((state) => state.saveError);
  const signedIn = useSession((state) => state.status === "signedIn");
  const [saving, setSaving] = useState(false);

  async function confirm() {
    if (!signedIn) {
      goTo("createAccount");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      // Once the plan exists, the root layout opens the app.
      await createPlan(useOnboarding.getState().answers);
    } catch (error) {
      setSaveError(errorMessage(error));
      setSaving(false);
    }
  }

  // Resumed here without a template (it's dropped when an answer changes):
  // build it again.
  useEffect(() => {
    if (!template) replaceWith("building");
  }, [template]);
  if (!template) return null;

  return (
    <QuestionPage
      title="Here’s your plan"
      subtitle="You can change any of this later."
      action={{
        label: "Looks good",
        onPress: () => void confirm(),
        loading: saving,
      }}
      secondary={
        <>
          <FormMessage message={saveError} />
          <Pressable
            accessibilityRole="button"
            onPress={editAnswers}
            disabled={saving}
            style={styles.edit}
          >
            {({ pressed }) => (
              <Text
                variant="bodyLarge"
                tone="secondary"
                style={{ opacity: pressed ? 0.6 : 1 }}
              >
                Edit options
              </Text>
            )}
          </Pressable>
        </>
      }
    >
      {template.groups.map((group, i) => (
        <Rise key={group.name} index={2 + i} style={styles.group}>
          <View style={styles.heading}>
            <Text variant="body" tone="secondary" accessibilityRole="header">
              {group.name}
            </Text>
            <View
              style={[styles.rule, { backgroundColor: colors.border.default }]}
            />
          </View>
          <View style={styles.pills}>
            {group.categories.map((category) => (
              <View
                key={category.name}
                style={[
                  styles.pill,
                  {
                    backgroundColor: colors.background.brandTint,
                    borderColor: colors.border.selected,
                  },
                ]}
              >
                <Text variant="body">{category.emoji}</Text>
                <Text variant="bodyStrong">{category.name}</Text>
              </View>
            ))}
          </View>
        </Rise>
      ))}
    </QuestionPage>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[3], marginBottom: space[3] },
  heading: { flexDirection: "row", alignItems: "center", gap: space[2] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  pill: {
    minHeight: sizes.chipLarge,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1.5],
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    borderWidth: 1,
  },
  edit: {
    minHeight: sizes.button.lg,
    alignItems: "center",
    justifyContent: "center",
  },
});
