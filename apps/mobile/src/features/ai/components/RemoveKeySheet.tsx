// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AiProvider } from "@monimata/shared-types";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text } from "@/ui";

import { useRemoveAiKey } from "../api/ai";
import { PROVIDERS } from "../providers";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  provider: AiProvider;
};

export function RemoveKeySheet({ isPresented, onDismiss, provider }: Props) {
  const remove = useRemoveAiKey();
  const { name, site } = PROVIDERS[provider];
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Remove your ${name} key?`}
      subtitle={`MoniMata deletes it and stops asking ${name}. What it already filed stays as it is. To stop the key working anywhere, delete it at ${site} too.`}
      footer={
        <Button
          label="Remove key"
          variant="danger"
          loading={remove.isPending}
          onPress={() => remove.mutate(undefined, { onSuccess: onDismiss })}
          testID="ai-key-remove-confirm"
        />
      }
      testID="ai-key-remove-sheet"
    >
      {remove.isError ? (
        <Text tone="danger">{errorMessage(remove.error)}</Text>
      ) : null}
    </Sheet>
  );
}
