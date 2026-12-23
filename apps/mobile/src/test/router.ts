/**
 * A stand-in for expo-router, for screens rendered outside a navigator.
 * Register it in a test file:
 *
 *   jest.mock("expo-router", () => require("@/test/router").routerMock());
 *
 * `router.calls` records where the screen went; `router.params` are its
 * search params. A screen's `Stack.Screen` renders its `headerRight`, so the
 * header's buttons can be pressed.
 */
import { createElement, Fragment, useEffect, type ReactNode } from "react";

type Call = [method: string, href: unknown];

const g = globalThis as unknown as {
  __router?: { calls: Call[]; params: Record<string, string> };
};

export const router = (g.__router ??= { calls: [], params: {} });

export function resetRouter(): void {
  router.calls = [];
  router.params = {};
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
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(effect, [effect]);
    },
    Stack: {
      Screen: ({ options }: { options?: { headerRight?: () => ReactNode } }) =>
        options?.headerRight
          ? createElement(Fragment, null, options.headerRight())
          : null,
    },
  };
}
