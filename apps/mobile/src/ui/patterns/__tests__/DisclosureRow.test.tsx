// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";

import { Text } from "../../primitives/Text";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { DisclosureRow } from "../DisclosureRow";
import { ListGroup } from "../ListGroup";

test("opens to show more under it, and says which it is", async () => {
  await render(
    <ThemeProvider>
      <ListGroup title="Questions">
        <DisclosureRow title="What is it?">
          <Text>Money without a job.</Text>
        </DisclosureRow>
        <DisclosureRow title="Can I hide it?">
          <Text>Yes.</Text>
        </DisclosureRow>
      </ListGroup>
    </ThemeProvider>,
  );
  const row = screen.getByRole("button", { name: "What is it?" });
  expect(row).toBeCollapsed();
  expect(screen.queryByText("Money without a job.")).toBeNull();

  await fireEvent.press(row);
  expect(row).toBeExpanded();
  expect(screen.getByText("Money without a job.")).toBeTruthy();
  // Each on its own.
  expect(screen.queryByText("Yes.")).toBeNull();

  await fireEvent.press(row);
  expect(row).toBeCollapsed();
  expect(screen.queryByText("Money without a job.")).toBeNull();
});
