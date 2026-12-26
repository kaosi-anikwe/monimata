// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  createContext,
  useContext,
  useRef,
  type ComponentRef,
  type ReactNode,
} from "react";
import { View } from "react-native";

type Target = Pick<ComponentRef<typeof View>, "measureLayout">;

/** Scrolls something in the form around it fully into view. */
export const RevealContext = createContext<(target: Target) => void>(() => {});

/**
 * A picker opened under its field. It takes its height once SwiftUI has laid
 * it out, and scrolls into view then: a calendar would otherwise open behind
 * the form's button.
 */
export function OpenedPicker({ children }: { children: ReactNode }) {
  const reveal = useContext(RevealContext);
  const view = useRef<ComponentRef<typeof View>>(null);
  return (
    <View
      ref={view}
      collapsable={false}
      onLayout={() => {
        if (view.current) reveal(view.current);
      }}
      testID="opened-picker"
    >
      {children}
    </View>
  );
}
