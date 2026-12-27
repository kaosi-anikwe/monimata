// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

// Import boundaries (ADR 0004 and apps/mobile/CLAUDE.md "Layout"):
// app → features → ui / lib. Only src/ui touches @expo/ui, and home-screen widgets.
const nativeUi = {
  group: ["@expo/ui", "@expo/ui/*"],
  message: "Import native UI through the components in @/ui (ADR 0004).",
};
const routes = {
  group: ["@/app", "@/app/*"],
  message: "Routes import features, never the other way round.",
};
const features = {
  group: ["@/features", "@/features/*"],
  message: "src/ui is shared by every feature, so it cannot depend on one.",
};

// react-native-mmkv keeps checking every store it opened (on foreground, on
// a memory warning) and crashes natively on a deleted one: erase instead.
const mmkvDelete = {
  group: ["react-native-mmkv"],
  importNames: ["deleteMMKV"],
  message:
    "A deleted MMKV store crashes the app later; empty it with clearAll() (src/lib/storage).",
};

// ES2023 array methods that type-check but Hermes in RN 0.88 doesn't have:
// they crash at runtime ("undefined is not a function").
const hermesMissing = ["toSorted", "toReversed", "toSpliced", "with"].map(
  (property) => ({
    property,
    message: `Hermes has no Array.prototype.${property}; copy the array and use the mutating method.`,
  }),
);

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "no-restricted-properties": ["error", ...hermesMissing] },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/ui/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [nativeUi, mmkvDelete] }],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}", "src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [nativeUi, routes, mmkvDelete] },
      ],
    },
  },
  {
    // A home-screen widget's layout runs without the app, so it can't use @/ui:
    // it's Expo UI's own components or nothing.
    files: ["src/features/widgets/widgets.*.tsx"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [routes, mmkvDelete] }],
    },
  },
  {
    files: ["src/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [features, routes, mmkvDelete] },
      ],
    },
  },
]);
