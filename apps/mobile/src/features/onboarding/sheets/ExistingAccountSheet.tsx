// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Google or Apple on Create account found an account that already
 * exists. Rather than drop the user somewhere unexpected, this says so;
 * closing it (Continue, a swipe or back) goes on as a sign-in would.
 */
import { Button, Sheet, Text } from "@/ui";

export function ExistingAccountSheet({
  email,
  isPresented,
  onContinue,
}: {
  email: string;
  isPresented: boolean;
  /** However the sheet is closed. */
  onContinue: () => void;
}) {
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onContinue}
      title="Welcome back"
      subtitle="You already have a MoniMata account, so we’ve signed you in to it."
      footer={<Button label="Continue" onPress={onContinue} />}
    >
      {email ? (
        <Text variant="bodyMedium" tone="secondary">
          Signed in as{" "}
          <Text variant="bodyMediumEmphasized" tone="primary">
            {email}
          </Text>
        </Text>
      ) : null}
    </Sheet>
  );
}
