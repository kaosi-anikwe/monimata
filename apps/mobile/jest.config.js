// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

const expoPreset = require("jest-expo/jest-preset");

// FlashList, MSW and some of MSW's dependencies ship only as ES modules, so
// Babel compiles them for Jest along with the React Native packages jest-expo lists.
const esmPackages = [
  "msw",
  "@msw",
  "@mswjs",
  "@open-draft",
  "rettime",
  "until-async",
  "cookie",
  "openapi-msw",
  "@shopify/flash-list",
];
const [nodeModules, ...otherIgnores] = expoPreset.transformIgnorePatterns;

/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testEnvironment: "<rootDir>/jest.environment.js",
  // FlashList's gives its lists and rows a size, without which it renders none.
  setupFiles: ["<rootDir>/jest.setup.js", "@shopify/flash-list/jestSetup"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  testMatch: ["<rootDir>/src/**/*.test.{js,ts,tsx}"],
  // jest-expo compiles .js/.ts only; some of those packages ship .mjs.
  transform: {
    ...expoPreset.transform,
    "\\.mjs$": expoPreset.transform["\\.[jt]sx?$"],
  },
  transformIgnorePatterns: [
    nodeModules.replace("(?!(", `(?!(${esmPackages.join("|")}|`),
    ...otherIgnores,
  ],
};
