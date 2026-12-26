// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  useCallback,
  useEffect,
  useRef,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  Keyboard,
  ScrollView,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";

import { RevealContext } from "../internal/OpenedPicker";
import { space } from "../tokens";

/** Room kept between the focused field and the edge it would hide behind. */
const MARGIN = space[4];

type Measurable = Pick<ComponentRef<typeof View>, "measureLayout">;

/**
 * A ScrollView for forms: when one of its text fields gains focus, or the
 * view shrinks for the keyboard (a sheet resizing above it) or its content
 * grows, it scrolls that field fully into view. React Native leaves a field
 * under the keyboard or a sheet's footer otherwise. A date or time picker
 * that opens under its field is scrolled into view too.
 */
export function KeyboardScrollView({
  children,
  contentContainerStyle,
  onLayout,
  onScroll,
  onContentSizeChange,
  ...props
}: ScrollViewProps & { children?: ReactNode }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const offset = useRef(0);
  const height = useRef(0);

  const revealView = useCallback((target: Measurable) => {
    if (!content.current || !height.current) return;
    target.measureLayout(content.current, (_x, y, _w, h) => {
      const top = offset.current;
      const bottom = top + height.current;
      if (y + h + MARGIN > bottom) {
        scroll.current?.scrollTo({ y: y + h + MARGIN - height.current });
      } else if (y - MARGIN < top) {
        scroll.current?.scrollTo({ y: Math.max(0, y - MARGIN) });
      }
    });
  }, []);
  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    if (input) revealView(input);
  }, [revealView]);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", reveal);
    return () => shown.remove();
  }, [reveal]);

  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onLayout={(event: LayoutChangeEvent) => {
        height.current = event.nativeEvent.layout.height;
        // The sheet shrank for the keyboard: keep the field in view.
        reveal();
        onLayout?.(event);
      }}
      onContentSizeChange={(width, newHeight) => {
        // Something above the field appeared and pushed it down.
        reveal();
        onContentSizeChange?.(width, newHeight);
      }}
      onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      }}
    >
      {/* Focus bubbles up from the fields, so a field focused while the
          keyboard is already up is revealed too. */}
      <View
        ref={content}
        collapsable={false}
        style={contentContainerStyle}
        testID={props.testID ? `${props.testID}-content` : undefined}
        onFocus={reveal}
      >
        <RevealContext.Provider value={revealView}>
          {children}
        </RevealContext.Provider>
      </View>
    </ScrollView>
  );
}
