import { render, screen } from "@testing-library/react-native";

import ShellCheck from "@/app/index";

test("shell check renders the app name and the typed route", async () => {
  await render(<ShellCheck />);
  expect(screen.getByText("MoniMata 0.9.0")).toBeTruthy();
  expect(screen.getByText(/typed route \/health/)).toBeTruthy();
});
