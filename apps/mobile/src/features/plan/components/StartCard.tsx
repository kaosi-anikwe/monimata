// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Plus } from "@untitledui/icons/Plus";
import { useRouter } from "expo-router";

import { useGettingStarted } from "@/features/help";
import { EmptyState } from "@/ui";

/** Where the plan starts, until there's an account: adding one, or the guide. */
export function StartCard() {
  const router = useRouter();
  const guide = useGettingStarted();
  return (
    <EmptyState
      title="Start working with real numbers"
      body="Add the accounts you spend from. Their balances fund Ready to Assign."
      action={{
        label: "Add account",
        icon: Plus,
        onPress: () =>
          router.push({ pathname: "/accounts", params: { add: "1" } }),
      }}
      secondaryAction={guide}
    />
  );
}
