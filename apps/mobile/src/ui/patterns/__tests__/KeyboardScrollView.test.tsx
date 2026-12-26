// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView, Text, TextInput, View } from "react-native";

import { OpenedPicker } from "../../internal/OpenedPicker";
import { KeyboardScrollView } from "../KeyboardScrollView";

/** A focused field whose layout in the scroll content is `y` and `height`. */
function focusAt(y: number, height: number) {
  jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue({
    measureLayout: (
      _to: unknown,
      done: (x: number, y: number, w: number, h: number) => void,
    ) => done(0, y, 300, height),
  } as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>);
}

afterEach(() => jest.restoreAllMocks());

async function show() {
  const scrollTo = jest.fn();
  jest
    .spyOn(
      ScrollView.prototype as unknown as { scrollTo: () => void },
      "scrollTo",
    )
    .mockImplementation(scrollTo);
  await render(
    <KeyboardScrollView testID="scroll" contentContainerStyle={{ gap: 12 }}>
      <Text>Emoji</Text>
    </KeyboardScrollView>,
  );
  return scrollTo;
}

const layout = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
});

test("lays its content out with the content style", async () => {
  await show();
  expect(screen.getByTestId("scroll-content")).toHaveStyle({ gap: 12 });
});

test("scrolls a field the keyboard would hide into view", async () => {
  const scrollTo = await show();
  focusAt(500, 56);
  // The sheet shrinks to 300 for the keyboard.
  await fireEvent(screen.getByTestId("scroll"), "layout", layout(300));
  expect(scrollTo).toHaveBeenCalledWith({ y: 500 + 56 + 16 - 300 });
});

test("leaves a field that's already in view alone", async () => {
  const scrollTo = await show();
  focusAt(100, 56);
  await fireEvent(screen.getByTestId("scroll"), "layout", layout(300));
  expect(scrollTo).not.toHaveBeenCalled();
});

test("scrolls a picker that opens under its field into view", async () => {
  const scrollTo = jest.fn();
  jest
    .spyOn(
      ScrollView.prototype as unknown as { scrollTo: () => void },
      "scrollTo",
    )
    .mockImplementation(scrollTo);
  jest
    .spyOn(
      View.prototype as unknown as {
        measureLayout: (
          to: unknown,
          done: (x: number, y: number, w: number, h: number) => void,
        ) => void;
      },
      "measureLayout",
    )
    .mockImplementation((_to, done) => done(0, 400, 300, 330));
  await render(
    <KeyboardScrollView testID="scroll">
      <OpenedPicker>
        <Text>December 2026</Text>
      </OpenedPicker>
    </KeyboardScrollView>,
  );
  await fireEvent(screen.getByTestId("scroll"), "layout", layout(500));
  scrollTo.mockClear();
  // SwiftUI has laid the calendar out.
  await fireEvent(screen.getByTestId("opened-picker"), "layout", layout(330));
  expect(scrollTo).toHaveBeenCalledWith({ y: 400 + 330 + 16 - 500 });
});
