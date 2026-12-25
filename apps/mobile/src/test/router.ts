/**
 * A stand-in for expo-router, for screens rendered outside a navigator.
 * Register it in a test file:
 *
 *   jest.mock("expo-router", () => require("@/test/router").routerMock());
 *
 * `router.calls` records where the screen went; `router.params` are its
 * search params, and `router.focused` is whether it's the one showing. A
 * screen's `Stack.Screen` renders its header's buttons, so
 * they can be pressed: Android's `headerRight`, or a stand-in for each of
 * iOS's native bar items, a menu with its actions as rows.
 */
import { createElement, Fragment, useEffect, type ReactNode } from "react";
import { Pressable, View } from "react-native";

type Call = [method: string, href: unknown];

const g = globalThis as unknown as {
  __router?: {
    calls: Call[];
    params: Record<string, string>;
    focused: boolean;
  };
};

export const router = (g.__router ??= {
  calls: [],
  params: {},
  focused: true,
});

export function resetRouter(): void {
  router.calls = [];
  router.params = {};
  router.focused = true;
}

type BarItem = {
  type: string;
  label: string;
  identifier?: string;
  accessibilityLabel?: string;
  onPress?: () => void;
  items?: BarItem[];
  menu?: { items: BarItem[] };
};

type HeaderOptions = {
  headerRight?: () => ReactNode;
  unstable_headerRightItems?: () => BarItem[];
};

function barItem(item: BarItem): ReactNode {
  const actions = (items: BarItem[]): BarItem[] =>
    items.flatMap((i) => (i.items ? actions(i.items) : [i]));
  return createElement(
    View,
    { key: item.identifier },
    createElement(Pressable, {
      accessibilityRole: "button",
      accessibilityLabel: item.accessibilityLabel,
      onPress: item.onPress,
      testID: item.identifier,
    }),
    item.menu
      ? actions(item.menu.items).map((action) =>
          createElement(Pressable, {
            key: action.label,
            accessibilityRole: "menuitem",
            accessibilityLabel: action.label,
            onPress: action.onPress,
          }),
        )
      : null,
  );
}

export function routerMock() {
  const record =
    (method: string) =>
    (href?: unknown): void => {
      router.calls.push([method, href]);
    };
  const fake = {
    push: record("push"),
    navigate: record("navigate"),
    replace: record("replace"),
    dismissTo: record("dismissTo"),
    back: record("back"),
    setParams: record("setParams"),
  };
  return {
    useRouter: () => fake,
    router: fake,
    useLocalSearchParams: () => router.params,
    // A link renders its contents; tests don't follow it.
    Link: ({ children }: { children?: ReactNode }) =>
      createElement(Fragment, null, children),
    useIsFocused: () => router.focused,
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(effect, [effect]);
    },
    Stack: {
      Screen: ({ options }: { options?: HeaderOptions }) =>
        createElement(
          Fragment,
          null,
          options?.headerRight?.(),
          options?.unstable_headerRightItems?.().map(barItem),
        ),
    },
  };
}
