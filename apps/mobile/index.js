// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

// First, so a crash in anything below is reported.
import "./src/lib/crashes";
// The app's entry. Android starts it with no screen when the user presses a
// button on a push, so what answers one is set up here, before the router.
import "./src/features/nudges/background";
import "expo-router/entry";
