// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * "Here's your plan" (Figma 45:7730): the starter plan's groups and
 * categories, built from the answers. Signed out, "Looks good" goes on to
 * Create account; signed in (with a trial or subscription, but no plan yet),
 * it creates the plan and goes on to "Your plan is ready".
 */
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { sizes, space, radius, Text, useTheme } from "@/ui";

import { createPlan } from "../api/plan";
import { FormMessage } from "../components/FormMessage";
import { QuestionPage } from "../components/QuestionPage";
import { SignedInAs } from "../components/SignedInAs";
import { Rise } from "../stage/enter";
import {
  editAnswers,
  goTo,
  replaceWith,
  setSaveError,
  showReady,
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
      showReady(await createPlan(useOnboarding.getState().answers));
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
      note={<SignedInAs index={0} />}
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
                variant="bodyLargeEmphasized"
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
            <Text
              variant="titleSmall"
              tone="secondary"
              accessibilityRole="header"
            >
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
                accessible
                accessibilityLabel={category.name}
                style={[
                  styles.pill,
                  {
                    backgroundColor: colors.background.brandTint,
                    borderColor: colors.border.selected,
                  },
                ]}
              >
                <Text variant="bodyLarge">{category.emoji}</Text>
                <Text variant="bodyLarge">{category.name}</Text>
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
