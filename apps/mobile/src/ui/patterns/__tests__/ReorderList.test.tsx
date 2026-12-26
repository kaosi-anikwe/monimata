// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { ThemeProvider } from "../../theme/ThemeProvider";
// Android's list is ours; iOS's is SwiftUI's own.
import { ReorderList } from "../ReorderList.android";
import { moved } from "../ReorderList.types";

test("moved puts an item at its new index", () => {
  expect(moved(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  expect(moved(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
});

test("screen readers move rows up and down within their section", async () => {
  const onMove = jest.fn();
  await render(
    <GestureHandlerRootView>
      <ThemeProvider>
        <ReorderList
          sections={[
            {
              id: "bills",
              title: "Bills",
              items: [
                { id: "rent", label: "Rent", emoji: "🏠" },
                { id: "power", label: "Electricity" },
              ],
            },
          ]}
          onMove={onMove}
        />
      </ThemeProvider>
    </GestureHandlerRootView>,
  );
  expect(screen.getByText("Bills")).toBeTruthy();
  const rent = screen.getByTestId("reorder-rent");
  expect(rent.props.accessibilityActions).toEqual([
    { name: "down", label: "Move down" },
  ]);
  await fireEvent(rent, "accessibilityAction", {
    nativeEvent: { actionName: "down" },
  });
  expect(onMove).toHaveBeenCalledWith("bills", 0, 1);
  await fireEvent(screen.getByTestId("reorder-power"), "accessibilityAction", {
    nativeEvent: { actionName: "up" },
  });
  expect(onMove).toHaveBeenCalledWith("bills", 1, 0);
});
