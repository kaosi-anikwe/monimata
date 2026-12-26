// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { AmountField } from "../AmountField";

function Field() {
  const [text, setText] = useState("");
  return (
    <ThemeProvider>
      <AmountField
        label="Amount"
        value={text}
        onChangeText={setText}
        testID="amount"
      />
    </ThemeProvider>
  );
}

test("separates thousands as they're typed and taken away", async () => {
  await render(<Field />);
  const field = screen.getByTestId("amount");
  for (const [typed, shown] of [
    ["1250", "1,250"],
    ["1,2500", "12,500"],
    ["12,500.", "12,500."],
    ["12,500.5", "12,500.5"],
    ["12,50", "1,250"],
    ["", ""],
  ] as const) {
    await fireEvent.changeText(field, typed);
    expect(field).toHaveProp("value", shown);
  }
});
