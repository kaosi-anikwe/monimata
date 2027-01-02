// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Config plugin that makes every part of the app for iPhones only.
 * `supportsTablet` in app.json covers the app, but `expo-widgets` always adds
 * the iPad to its own target.
 *
 * Keep it before `expo-widgets` in app.json: the first plugin's change to the
 * Xcode project is made last, once that target is there.
 */
const { withXcodeProject } = require("expo/config-plugins");

module.exports = (config) =>
  withXcodeProject(config, (mod) => {
    const configurations = mod.modResults.pbxXCBuildConfigurationSection();
    for (const { buildSettings } of Object.values(configurations)) {
      if (buildSettings?.TARGETED_DEVICE_FAMILY) {
        buildSettings.TARGETED_DEVICE_FAMILY = '"1"';
      }
    }
    return mod;
  });
