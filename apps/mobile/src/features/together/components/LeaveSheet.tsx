// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text, space } from "@/ui";

import { useLeave } from "../api/together";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  plan: { id: string; name: string };
};

/** What leaving a shared plan changes, before doing it. */
export function LeaveSheet({ isPresented, onDismiss, plan }: Props) {
  const leave = useLeave(plan.id, plan.name, onDismiss);
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Leave “${plan.name}”?`}
      footer={
        <Button
          label="Leave plan"
          variant="danger"
          loading={leave.isPending}
          onPress={() => leave.mutate()}
          testID="leave-confirm"
        />
      }
      testID="leave"
    >
      <View style={styles.body}>
        <Text>
          The accounts you added are closed in it, so you can add them to a plan
          of your own. The transactions in them stay for everyone else.
        </Text>
        <Text>To come back, you&apos;ll need another invite.</Text>
        {leave.isError ? (
          <Text tone="danger" accessibilityRole="alert">
            {errorMessage(leave.error)}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space[3] } });
