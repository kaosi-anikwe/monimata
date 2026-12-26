// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * "Let's build your plan" (Figma 55:10896) and "Building your plan" (Figma
 * 55:10126). The stage's logo sits above both; Building's logo breathes over
 * a lime wash while the API builds the starter plan from the answers.
 */
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { Loading02 } from "@untitledui/icons/Loading02";
import { Receipt } from "@untitledui/icons/Receipt";
import { Stars02 } from "@untitledui/icons/Stars02";
import { Users03 } from "@untitledui/icons/Users03";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  Icon,
  layout,
  ProgressBar,
  radius,
  sizes,
  space,
  Text,
  useTheme,
  type UntitledIcon,
} from "@/ui";

import { buildTemplate } from "../api/plan";
import { FormMessage } from "../components/FormMessage";
import { BottomActions, useActionBottom } from "../components/QuestionPage";
import { debtLine } from "../questionnaire";
import { Rise } from "../stage/enter";
import { buildContentTop, type Frame } from "../stage/poses";
import { goTo, replaceWith, setTemplate, useOnboarding } from "../store";

/** Figma: the card and the progress bar are 276 wide. */
const CARD_WIDTH = 276;

type Row = { label: string; icon: UntitledIcon | "done" | "busy" | "waiting" };

function Checklist({
  rows,
  index,
  gap = space[6],
}: {
  rows: Row[];
  index: number;
  /** Space above the card. */
  gap?: number;
}) {
  const { colors } = useTheme();
  return (
    <Rise
      index={index}
      style={[
        styles.card,
        {
          marginTop: gap,
          backgroundColor: colors.background.card,
          borderColor: colors.border.default,
        },
      ]}
    >
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <RowIcon icon={row.icon} />
          <Text variant="titleSmall" tone="secondary" style={styles.rowLabel}>
            {row.label}
          </Text>
        </View>
      ))}
    </Rise>
  );
}

function RowIcon({ icon }: { icon: Row["icon"] }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  if (icon === "done") {
    return (
      <View accessibilityLabel="Done">
        <Icon icon={CheckCircle} size="sm" color={colors.text.positive} />
      </View>
    );
  }
  if (icon === "busy") {
    return (
      <Animated.View
        accessibilityLabel="In progress"
        style={reduced ? null : spin}
      >
        <Icon icon={Loading02} size="sm" color={colors.text.secondary} />
      </Animated.View>
    );
  }
  if (icon === "waiting") {
    return <Icon icon={CheckCircle} size="sm" color={colors.border.default} />;
  }
  return <Icon icon={icon} size="sm" color={colors.text.secondary} />;
}

const spin = {
  animationName: {
    from: { transform: [{ rotate: "0deg" }] },
    to: { transform: [{ rotate: "360deg" }] },
  },
  animationDuration: 1000,
  animationIterationCount: "infinite",
  animationTimingFunction: "linear",
} as const;

export function LetsBuildPage({ frame }: { frame: Frame }) {
  const bottom = useActionBottom();
  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Scrolls when large text makes it taller than the screen. */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: buildContentTop("build", frame) + space[1.5],
            paddingBottom: bottom + sizes.button.lg + space[6],
          },
        ]}
      >
        <Rise index={0}>
          <Text
            variant="titleLargeEmphasized"
            style={styles.center}
            accessibilityRole="header"
          >
            Let’s build your plan
          </Text>
        </Rise>
        <Rise index={1} style={styles.subtitle}>
          <Text tone="secondary" style={styles.center}>
            A few quick questions and MoniMata sets up categories that fit your
            life.
          </Text>
        </Rise>
        <Checklist
          index={2}
          rows={[
            { label: "Bills and essentials", icon: Users03 },
            { label: "Debts and savings", icon: Receipt },
            { label: "Fun money", icon: Stars02 },
          ]}
        />
      </ScrollView>
      <BottomActions>
        <Button label="Let’s go" onPress={() => goTo("household")} />
      </BottomActions>
    </View>
  );
}

/** Each checklist row takes this long, so the build reads as work done. */
const ROW_MS = 800;
/** A moment on the finished list before the preview. */
const SETTLE_MS = 500;

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export function BuildingPage({ frame }: { frame: Frame }) {
  const bottom = useActionBottom();
  const debts = useOnboarding((state) => state.answers.debts);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const request = buildTemplate(useOnboarding.getState().answers);
    // Handled below; this keeps an early failure from being reported as
    // unhandled while the first rows are still ticking.
    request.catch(() => {});
    void (async () => {
      try {
        await wait(ROW_MS);
        if (cancelled) return;
        setDone(1);
        await wait(ROW_MS);
        if (cancelled) return;
        setDone(2);
        const [template] = await Promise.all([request, wait(ROW_MS)]);
        if (cancelled) return;
        setDone(3);
        setTemplate(template);
        await wait(SETTLE_MS);
        if (!cancelled) replaceWith("preview");
      } catch (failure) {
        if (!cancelled) setError(errorMessage(failure));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const state = (row: number): Row["icon"] =>
    done > row ? "done" : done === row && !error ? "busy" : "waiting";

  return (
    <View style={StyleSheet.absoluteFill}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: buildContentTop("building", frame) + space[12],
            paddingBottom: bottom,
          },
        ]}
      >
        <Rise index={0} style={styles.progress}>
          <ProgressBar
            value={done / 3}
            size="lg"
            accessibilityLabel="Building your plan"
          />
        </Rise>
        <Checklist
          index={1}
          gap={space[3]}
          rows={[
            { label: "Bills and essentials", icon: state(0) },
            { label: debtLine(debts), icon: state(1) },
            { label: "Fun money", icon: state(2) },
          ]}
        />
        {error ? (
          <View style={styles.error}>
            <FormMessage message={error} />
            <Button
              label="Try again"
              onPress={() => {
                setError(null);
                setDone(0);
                setAttempt((n) => n + 1);
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", paddingHorizontal: layout.screenPadding },
  center: { textAlign: "center" },
  subtitle: { marginTop: space[3], maxWidth: 263 },
  card: {
    width: CARD_WIDTH,
    maxWidth: "100%",
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[1.5],
  },
  row: { flexDirection: "row", alignItems: "center", gap: space[2.5] },
  rowLabel: { flexShrink: 1 },
  progress: { width: CARD_WIDTH, maxWidth: "100%" },
  error: { alignSelf: "stretch", marginTop: space[6], gap: space[3] },
});
