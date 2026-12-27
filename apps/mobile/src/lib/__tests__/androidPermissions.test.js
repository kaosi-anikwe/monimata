// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

const { expo } = require("../../../app.json");

/**
 * Google Play rejects a money app that asks for these, even in a test track.
 * Expo's packages bring some with them, so leaving them out of `permissions`
 * isn't enough: they have to be blocked. Nothing needs them, since photos and
 * files come from the phone's own pickers.
 */
test.each([
  "READ_EXTERNAL_STORAGE",
  "WRITE_EXTERNAL_STORAGE",
  "READ_MEDIA_IMAGES",
  "READ_MEDIA_VIDEO",
])("%s is blocked", (name) => {
  expect(expo.android.blockedPermissions).toContain(
    `android.permission.${name}`,
  );
  expect(expo.android.permissions).not.toContain(`android.permission.${name}`);
});
