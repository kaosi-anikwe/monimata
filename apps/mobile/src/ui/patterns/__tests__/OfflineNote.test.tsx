// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";

import { OfflineNote } from "../OfflineNote";

test("says what's on screen was saved earlier", async () => {
  await render(<OfflineNote>Offline. These were saved.</OfflineNote>);
  expect(screen.getByText("Offline. These were saved.")).toBeTruthy();
});
