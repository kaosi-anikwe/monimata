// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { UseQueryResult } from "@tanstack/react-query";
import { ActivityIndicator, StyleSheet } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { EmptyState, space, useTheme } from "@/ui";

/** While there's nothing to read yet: loading, or why it didn't load. */
export function LoadState({
  query,
  title,
}: {
  query: Pick<UseQueryResult, "isError" | "error" | "refetch">;
  /** What didn't load. */
  title: string;
}) {
  const { colors } = useTheme();
  if (query.isError) {
    return (
      <EmptyState
        title={title}
        body={errorMessage(query.error)}
        action={{ label: "Try again", onPress: () => void query.refetch() }}
        framed={false}
        style={styles.state}
      />
    );
  }
  return (
    <ActivityIndicator
      accessibilityLabel="Loading"
      color={colors.text.secondary}
      style={styles.state}
    />
  );
}

const styles = StyleSheet.create({ state: { marginTop: space[10] } });
