// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AiProvider } from "@monimata/shared-types";
import { LinkExternal01 } from "@untitledui/icons/LinkExternal01";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  ChipGroup,
  KeyboardScrollView,
  Sheet,
  Text,
  TextField,
  space,
  successFeedback,
} from "@/ui";

import { useSaveAiKey } from "../api/ai";
import { PROVIDER_IDS, PROVIDERS } from "../providers";

/** How long the button's tick shows before the sheet closes. */
const DONE_MS = 700;

const CHOICES = PROVIDER_IDS.map((value) => ({
  value,
  label: PROVIDERS[value].name,
  testID: `ai-key-provider-${value}`,
}));

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  provider: AiProvider;
  /** Replacing the key there is, which may be with another provider's. */
  replacing: boolean;
};

/**
 * Adding a provider's key: where to get one, what to know first, and the key
 * itself, which is checked before it's kept. Give it a new `key` when it
 * opens.
 */
export function AddKeySheet({
  isPresented,
  onDismiss,
  provider: first,
  replacing,
}: Props) {
  const save = useSaveAiKey();
  const [provider, setProvider] = useState(first);
  const [value, setValue] = useState("");
  const [done, setDone] = useState(false);
  const { name, note, site, keysUrl } = PROVIDERS[provider];

  const submit = () => {
    if (!value.trim() || save.isPending || done) return;
    save.mutate(
      { provider, key: value.trim() },
      {
        onSuccess: () => {
          successFeedback();
          setDone(true);
          setTimeout(onDismiss, DONE_MS);
        },
      },
    );
  };

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={replacing ? "Replace your key" : `Add your ${name} key`}
      footer={
        <Button
          label={replacing ? "Replace key" : "Add key"}
          onPress={submit}
          disabled={!value.trim()}
          loading={save.isPending}
          done={done}
          testID="ai-key-save"
        />
      }
      testID="ai-key-sheet"
    >
      <KeyboardScrollView contentContainerStyle={styles.body}>
        {replacing ? (
          <ChipGroup
            accessibilityLabel="Provider"
            options={CHOICES}
            value={provider}
            onChange={(next) => {
              setProvider(next);
              save.reset();
            }}
            appearance="tint"
          />
        ) : null}
        <Text tone="secondary">{note}</Text>
        <Button
          label={`Get a key from ${site}`}
          icon={LinkExternal01}
          variant="secondary"
          onPress={() => void WebBrowser.openBrowserAsync(keysUrl)}
          testID="ai-key-get"
        />
        <TextField
          label="API key"
          secure
          placeholder="Paste it here"
          value={value}
          onChangeText={(text) => {
            setValue(text);
            save.reset();
          }}
          error={save.isError ? errorMessage(save.error) : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          // It's no password: nothing should offer to fill it or save it.
          autoComplete="off"
          textContentType="none"
          importantForAutofill="no"
          returnKeyType="go"
          onSubmitEditing={submit}
          editable={!save.isPending && !done}
          testID="ai-key-field"
        />
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4], paddingBottom: space[2] },
});
