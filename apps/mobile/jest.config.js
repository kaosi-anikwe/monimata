const expoPreset = require("jest-expo/jest-preset");

// MSW and some of its dependencies ship only as ES modules, so Babel
// compiles them for Jest along with the React Native packages jest-expo lists.
const esmPackages = [
  "msw",
  "@msw",
  "@mswjs",
  "@open-draft",
  "rettime",
  "until-async",
  "cookie",
  "openapi-msw",
];
const [nodeModules, ...otherIgnores] = expoPreset.transformIgnorePatterns;

/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testEnvironment: "<rootDir>/jest.environment.js",
  setupFiles: ["<rootDir>/jest.setup.js"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  testMatch: ["<rootDir>/src/**/*.test.ts", "<rootDir>/src/**/*.test.tsx"],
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
