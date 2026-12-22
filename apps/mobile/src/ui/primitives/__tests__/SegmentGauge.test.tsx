import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { SegmentGauge } from "../SegmentGauge";

test("draws a segment per share, and reads as one", async () => {
  await render(
    <SegmentGauge
      segments={[
        { value: 30, color: "#7C8DA6" },
        { value: 0, color: "#A8E063" },
        { value: 10, color: "#2D6A2D" },
      ]}
      accessibilityLabel="Everyday Spendings"
      testID="gauge"
    >
      <Text>Available</Text>
    </SegmentGauge>,
  );
  expect(
    screen.getByRole("image", { name: "Everyday Spendings" }),
  ).toBeTruthy();
  expect(screen.getByText("Available")).toBeTruthy();
  // The empty share draws nothing.
  expect(screen.getAllByTestId("gauge-segment")).toHaveLength(2);
});

test("with nothing to split, it's an empty track", async () => {
  await render(
    <SegmentGauge
      segments={[]}
      accessibilityLabel="Nothing yet"
      testID="gauge"
    />,
  );
  expect(screen.getByTestId("gauge-track")).toBeTruthy();
  expect(screen.queryByTestId("gauge-segment")).toBeNull();
});
