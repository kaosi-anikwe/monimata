// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { UseQueryResult } from "@tanstack/react-query";
import { ActivityIndicator, StyleSheet } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { EmptyState, space, useTheme } from "@/ui";

/** What a report shows before it has figures: loading, offline or failed. */
export function ReportState({
  query,
}: {
  query: Pick<UseQueryResult, "isError" | "error" | "fetchStatus" | "refetch">;
}) {
  const { colors } = useTheme();
  if (!query.isError && query.fetchStatus !== "paused") {
    return (
      <ActivityIndicator
        accessibilityLabel="Loading your report"
        color={colors.text.secondary}
        style={styles.loading}
      />
    );
  }
  return (
    <EmptyState
      title="This didn't load"
      body={
        query.isError
          ? errorMessage(query.error)
          : "It'll load once you're back online."
      }
      action={
        query.isError
          ? { label: "Try again", onPress: () => void query.refetch() }
          : undefined
      }
      framed={false}
      style={styles.loading}
    />
  );
}

const styles = StyleSheet.create({ loading: { marginTop: space[10] } });
