// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

// Import boundaries (ADR 0004 and apps/mobile/CLAUDE.md "Layout"):
// app → features → ui / lib. Only src/ui touches @expo/ui.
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

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/ui/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [nativeUi] }] },
  },
  {
    files: ["src/features/**/*.{ts,tsx}", "src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [nativeUi, routes] }],
    },
  },
  {
    files: ["src/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [features, routes] }],
    },
  },
]);
