// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

const { getSentryExpoConfig } = require("@sentry/react-native/metro");

// Expo finds the monorepo by itself: its root is where Metro serves from,
// watches, and looks for packages. Changing any of these here breaks release
// builds, whose steps each work out the app's entry from that root.
//
// Sentry's version of Expo's settings gives each bundle the ID that matches a
// crash report to its source map.
module.exports = getSentryExpoConfig(__dirname);
