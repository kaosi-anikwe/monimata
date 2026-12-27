// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The layouts as the phone runs them: compiled to text, by themselves, with
 * nothing around but Expo UI. One that used anything else would fail here.
 */
import { widgetColors } from "../colors";
import type { WidgetProps, WidgetView } from "../types";

const mockLayouts: string[] = [];
jest.mock("expo-widgets", () => ({
  createWidget: (_name: string, layout: string) => {
    mockLayouts.push(layout);
    return { updateSnapshot() {}, updateTimeline() {} };
  },
}));

type Node = { type: string; props: Record<string, unknown> };

/** Every name the layout doesn't define itself is one of Expo UI's: a
 * component draws a node of its name, and a modifier is what it was given. */
function run(layout: string, props: WidgetProps, environment: object): Node {
  const jsx = (type: string, given: Node["props"]) => ({ type, props: given });
  const known: Record<string, unknown> = {
    _jsx: jsx,
    _jsxs: jsx,
    Date,
    Infinity,
    undefined,
  };
  const scope = new Proxy(known, {
    has: () => true,
    get: (_, name) => {
      if (typeof name !== "string") return undefined;
      if (name in known) return known[name];
      if (/^[A-Z]/.test(name)) return name;
      return (...args: unknown[]) => ({ [name]: args });
    },
  });
  return (
    new Function("scope", `with (scope) { return (${layout}); }`)(scope) as (
      props: WidgetProps,
      environment: object,
    ) => Node
  )(props, environment);
}

const layouts = () => {
  mockLayouts.length = 0;
  jest.isolateModules(() => {
    jest.requireActual("../widgets.android");
    jest.requireActual("../widgets.ios");
  });
  return { android: mockLayouts[0]!, ios: mockLayouts.at(-1)! };
};

const draws = (os: "android" | "ios", view: WidgetView, more: object = {}) =>
  JSON.stringify(
    run(
      layouts()[os],
      { ...view, colors: widgetColors },
      { colorScheme: "light", ...more },
    ),
  );

const AVAILABLE: WidgetView = {
  title: "Ready to Assign",
  url: "monimata-mobile://",
  headline: { text: "₦12,000.00", tone: "primary" },
  month: "2026-12",
};
const REVIEW: WidgetView = {
  title: "To review",
  url: "monimata-mobile://review",
  headline: { text: "3", tone: "primary" },
  streak: { text: "12-day streak", lit: true, day: "2026-12-11" },
};
const row = (id: number) => ({
  id: `${id}`,
  name: `Category ${id}.`,
  amount: "₦1.00",
  tone: "warning" as const,
  bar: { share: 0.5, color: "warning" as const },
  url: `monimata-mobile://category/${id}`,
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-11T09:00:00Z") });
});
afterEach(() => jest.useRealTimers());

describe.each(["android", "ios"] as const)("on %s", (os) => {
  test("last month's amounts give way once it's over in Lagos", () => {
    // 23:30 on the 31st in Lagos, then half past midnight.
    jest.setSystemTime(new Date("2026-12-31T22:30:00Z"));
    expect(draws(os, AVAILABLE)).toContain("₦12,000.00");
    jest.setSystemTime(new Date("2026-12-31T23:30:00Z"));
    const drawn = draws(os, AVAILABLE);
    expect(drawn).not.toContain("₦12,000.00");
    expect(drawn).toContain("It's a new month.");
  });

  test("the flame is lit only on its day, and the streak goes after the next", () => {
    const { flame, unlit } = widgetColors.light;
    expect(draws(os, REVIEW)).toContain(flame);
    jest.setSystemTime(new Date("2026-12-12T09:00:00Z"));
    const next = draws(os, REVIEW);
    expect(next).toContain(unlit);
    expect(next).not.toContain(flame);
    expect(next).toContain("12-day streak");
    jest.setSystemTime(new Date("2026-12-13T09:00:00Z"));
    expect(draws(os, REVIEW)).not.toContain("12-day streak");
  });

  test("it follows the phone's dark mode, and each row opens its category", () => {
    const view: WidgetView = { ...AVAILABLE, rows: [row(1)] };
    const drawn = draws(os, view, { colorScheme: "dark" });
    expect(drawn).toContain(widgetColors.dark.background);
    expect(drawn).toContain("monimata-mobile://category/1");
  });
});

test("an iPhone shows as many rows as fit", () => {
  const view: WidgetView = {
    title: "Top priorities",
    url: "monimata-mobile://",
    rows: [1, 2, 3, 4, 5, 6].map(row),
  };
  const medium = draws("ios", view, { widgetFamily: "systemMedium" });
  expect(medium).toContain("Category 4.");
  expect(medium).not.toContain("Category 5.");
  expect(draws("ios", view, { widgetFamily: "systemLarge" })).toContain(
    "Category 6.",
  );
});
