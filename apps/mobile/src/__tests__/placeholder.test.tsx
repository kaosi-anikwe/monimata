import { render, screen } from "@testing-library/react-native";

import Placeholder from "@/app/(app)/index";

test("placeholder shows the app name and links to the gallery in development", async () => {
  await render(<Placeholder />);
  expect(screen.getByText("MoniMata 0.9.0")).toBeTruthy();
  expect(screen.getByText("Open UI gallery")).toBeTruthy();
});
