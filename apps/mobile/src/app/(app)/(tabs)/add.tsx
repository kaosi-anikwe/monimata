// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Redirect } from "expo-router";

/**
 * iOS's + in the tab bar needs a route behind it. A tap opens the add screen
 * over the tabs instead of switching to this (see the layout); anything else
 * that lands here goes there too.
 */
export default function AddTab() {
  return <Redirect href="/add-transaction" />;
}
