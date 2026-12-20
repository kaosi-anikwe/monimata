/**
 * Q69: Google or Apple on Create account found an account that already
 * exists. Rather than drop the user somewhere unexpected, this says so;
 * closing it (Continue or a swipe) goes on as a sign-in would.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import { StyleSheet } from "react-native";

import { meQuery } from "@/lib/auth/gateway";
import { useCurrentUser } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import { Button, SheetScaffold, Text } from "@/ui";

import { afterSignIn } from "../finish";

export function ExistingAccountSheet() {
  const { data: me } = useCurrentUser();
  const email = me?.email ?? "";

  // Leaving the sheet, however it's closed, carries on.
  useEffect(
    () => () =>
      afterSignIn({
        email: queryClient.getQueryData(meQuery.queryKey)?.email ?? "",
      }),
    [],
  );

  return (
    <SheetScaffold
      title="Welcome back"
      subtitle="You already have a MoniMata account, so we’ve signed you in to it."
      scroll={false}
      style={styles.sheet}
      footer={<Button label="Continue" onPress={() => router.back()} />}
    >
      {email ? (
        <Text variant="body" tone="secondary">
          Signed in as{" "}
          <Text variant="bodyStrong" tone="primary">
            {email}
          </Text>
        </Text>
      ) : null}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  // Sized to its content (the route's fitToContents detent).
  sheet: { flex: 0 },
});
