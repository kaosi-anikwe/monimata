// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

// jest-expo's environment, keeping Node's own fetch classes. Expo's setup
// replaces the global `fetch` with expo/fetch, which in Jest runs on a mocked
// native module that MSW can't intercept; jest.setup.js puts these back.
const expoPreset = require("jest-expo/jest-preset");
const { TestEnvironment } = require(expoPreset.testEnvironment);

const fetchGlobals = ["fetch", "Request", "Response", "Headers", "FormData"];

class Environment extends TestEnvironment {
  constructor(...args) {
    super(...args);
    this.global.__nodeFetchGlobals = Object.fromEntries(
      fetchGlobals.map((name) => [name, this.global[name]]),
    );
  }
}

module.exports = Environment;
