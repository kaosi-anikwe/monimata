import { useEffect, useRef, type ComponentRef, type ReactNode } from "react";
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

import { space } from "../tokens";

/** Room kept between the focused field and the edge it would hide behind. */
const MARGIN = space[4];

/**
 * A ScrollView for forms: when one of its text fields gains focus, or the
 * view shrinks for the keyboard (a sheet resizing above it) or its content
 * grows, it scrolls that field fully into view. React Native leaves a field under the keyboard or
 * a sheet's footer otherwise.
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

  const reveal = () => {
    const input = TextInput.State.currentlyFocusedInput();
    if (!input || !content.current || !height.current) return;
    input.measureLayout(content.current, (_x, y, _w, h) => {
      const top = offset.current;
      const bottom = top + height.current;
      if (y + h + MARGIN > bottom) {
        scroll.current?.scrollTo({ y: y + h + MARGIN - height.current });
      } else if (y - MARGIN < top) {
        scroll.current?.scrollTo({ y: Math.max(0, y - MARGIN) });
      }
    });
  };

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", reveal);
    return () => shown.remove();
  }, []);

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
        {children}
      </View>
    </ScrollView>
  );
}
