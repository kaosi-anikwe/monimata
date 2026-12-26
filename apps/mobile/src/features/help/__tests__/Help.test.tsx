// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Help: its guides, questions and support, an article drawn from what the API
 * gives, its video, and the website's links that open one.
 */
import type { Help, HelpArticle, HelpText } from "@monimata/shared-types";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { HttpResponse } from "msw";
import type { ReactElement } from "react";
import { Linking, Share } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { apiQuery } from "@/lib/api/client";
import { queryClient } from "@/lib/query/queryClient";
import { resetRouter, router } from "@/test/router";
import { api, server, settleQueries, startMswServer } from "@/test/server";
import { Text, ThemeProvider } from "@/ui";

import { useGettingStarted } from "../hooks/useGettingStarted";
import { routeOf } from "../links";
import { ArticleScreen } from "../screens/ArticleScreen";
import { HelpScreen } from "../screens/HelpScreen";
import { VideoScreen } from "../screens/VideoScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

startMswServer();

type Span = HelpText["spans"][number];

const span = (text: string, look: Partial<Span> = {}): Span => ({
  text,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  code: false,
  href: null,
  ...look,
});
const text = (
  content: string | Span[],
  look: Partial<HelpText> = {},
): HelpText => ({
  type: "text",
  style: "normal",
  marker: null,
  level: 0,
  spans: typeof content === "string" ? [span(content)] : content,
  ...look,
});

const failed = (status: number, detail: string) =>
  HttpResponse.json({ detail }, { status }) as never;

let help: Help;
let article: HelpArticle;

beforeEach(() => {
  resetRouter();
  queryClient.clear();
  jest.clearAllMocks();
  help = {
    videos: [],
    sections: [
      {
        title: "Guides",
        articles: [
          {
            slug: "account-setup",
            title: "Getting started",
            excerpt: "From zero to a plan.",
            cover: null,
            minutes: 5,
            has_video: false,
          },
        ],
      },
      {
        title: "Blog",
        articles: [
          {
            slug: "zero-based",
            title: "Zero-based budgeting",
            excerpt: null,
            cover: null,
            minutes: 4,
            has_video: true,
          },
        ],
      },
    ],
    questions: [
      {
        id: "q1",
        question: "What is Ready to Assign?",
        answer: [text("Money without a job yet.")],
      },
    ],
  };
  article = {
    slug: "account-setup",
    title: "Getting started",
    excerpt: null,
    cover: null,
    minutes: 5,
    has_video: false,
    url: "https://monimata.ng/guides/account-setup/",
    body: [text("Make your plan.")],
  };
  router.params = { slug: "account-setup" };
  server.use(
    api.get("/help", ({ response }) => response(200).json(help)),
    api.get("/help/articles/{slug}", ({ params, response }) =>
      params.slug === article.slug
        ? response(200).json(article)
        : failed(404, "That article isn't here any more."),
    ),
  );
});

afterEach(() => {
  onlineManager.setOnline(true);
  return settleQueries(queryClient);
});

function show(what: ReactElement) {
  return render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>{what}</ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

const press = async (id: string) =>
  fireEvent.press(await screen.findByTestId(id));

const opened = (slug: string, section?: string) => [
  "push",
  {
    pathname: "/help/[slug]",
    params: section ? { slug, section } : { slug },
  },
];

const video = (id: string, title: string) => ({
  id,
  title,
  youtube_id: "abcdefghijk",
  description: null,
});
const tab = async (name: string) =>
  fireEvent.press(await screen.findByRole("tab", { name }));

describe("Help", () => {
  test("Read has the guides and the blog's posts", async () => {
    await show(<HelpScreen />);
    // The one to start with leads, with what it's about.
    expect(
      await screen.findByRole("button", {
        name: "Getting started. 5 min read. From zero to a plan.",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("header", { name: "Blog" })).toBeTruthy();
    // It was the only guide, so there's no list of more.
    expect(screen.queryByRole("header", { name: "Guides" })).toBeNull();
    await press("article-account-setup");
    await press("article-zero-based");
    expect(router.calls).toEqual([
      opened("account-setup"),
      opened("zero-based"),
    ]);
  });

  test("Watch comes with the first video, and leads with the latest", async () => {
    await show(<HelpScreen />);
    await screen.findByTestId("help-tabs");
    expect(screen.queryByRole("tab", { name: "Watch" })).toBeNull();

    help.videos = [video("v2", "Newest"), video("v1", "A tour")];
    await queryClient.invalidateQueries();
    await tab("Watch");
    expect(screen.getByRole("header", { name: "More videos" })).toBeTruthy();
    await press("video-v2");
    await press("video-v1");
    expect(router.calls).toEqual([
      ["push", { pathname: "/watch/[id]", params: { id: "v2" } }],
      ["push", { pathname: "/watch/[id]", params: { id: "v1" } }],
    ]);
  });

  test("an FAQ opens to its answer, and closes", async () => {
    await show(<HelpScreen />);
    await tab("Support");
    expect(screen.getByRole("header", { name: "FAQs" })).toBeTruthy();
    const question = screen.getByTestId("question-q1");
    expect(screen.queryByText("Money without a job yet.")).toBeNull();

    await fireEvent.press(question);
    expect(screen.getByText("Money without a job yet.")).toBeTruthy();
    expect(question).toBeExpanded();

    await fireEvent.press(question);
    expect(screen.queryByText("Money without a job yet.")).toBeNull();
  });

  test("support is an email with the version in it", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
    await show(<HelpScreen />);
    await tab("Support");
    await press("help-support");
    const [mail] = openURL.mock.calls[0]!;
    expect(mail).toMatch(/^mailto:support@monimata\.ng\?subject=/);
    expect(decodeURIComponent(mail)).toMatch(/MoniMata \d+\.\d+\.\d+ on /);
  });

  test("without an email app, the address is copied", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no app"));
    await show(<HelpScreen />);
    await tab("Support");
    await press("help-support");
    expect(await screen.findByTestId("help-copied")).toBeTruthy();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      "support@monimata.ng",
    );
  });

  test("support is there when the rest doesn't load", async () => {
    let fail = true;
    server.use(
      api.get("/help", ({ response }) =>
        fail ? failed(502, "Help isn't available.") : response(200).json(help),
      ),
    );
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ queries: { retry: false } });
    await show(<HelpScreen />);
    expect(await screen.findByText("Help didn't load")).toBeTruthy();
    expect(screen.getByTestId("help-support")).toBeTruthy();

    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("article-account-setup")).toBeTruthy();
    queryClient.setDefaultOptions(defaults);
  });
});

describe("An article", () => {
  test("draws each kind of block", async () => {
    article.body = [
      text("Add an account", { style: "h2" }),
      text("Open Accounts", { marker: "1.", level: 1 }),
      text("Tap Add account", { marker: "•", level: 2 }),
      text("Every naira has a job", { style: "quote" }),
      { type: "callout", tone: "tip", text: "Start with one." },
      { type: "code", code: "from:bank" },
      {
        type: "image",
        url: "https://cdn.sanity.io/a.png?w=1200",
        width: 800,
        height: 400,
        alt: "The Accounts tab",
        caption: "Your accounts",
      },
    ];
    await show(<ArticleScreen />);
    expect(
      await screen.findByRole("header", { name: "Add an account" }),
    ).toBeTruthy();
    expect(screen.getByText("1.")).toBeTruthy();
    for (const words of [
      "Open Accounts",
      "Tap Add account",
      "Every naira has a job",
      "Start with one.",
      "from:bank",
      "Your accounts",
    ]) {
      expect(screen.getByText(words)).toBeTruthy();
    }
    await fireEvent.press(screen.getByLabelText("The Accounts tab"));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://cdn.sanity.io/a.png?w=1200",
    );
  });

  test("its links to articles open here, and others outside", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
    article.body = [
      text([
        span("Read "),
        span("the alerts guide", {
          href: "https://monimata.ng/guides/email-setup/",
        }),
        span("the policy", { href: "https://monimata.ng/privacy-policy" }),
        span("write to us", { href: "mailto:support@monimata.ng" }),
      ]),
    ];
    await show(<ArticleScreen />);
    await fireEvent.press(await screen.findByText("the alerts guide"));
    expect(router.calls).toEqual([opened("email-setup", "guides")]);
    await fireEvent.press(screen.getByText("the policy"));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://monimata.ng/privacy-policy",
    );
    await fireEvent.press(screen.getByText("write to us"));
    expect(openURL).toHaveBeenCalledWith("mailto:support@monimata.ng");
  });

  test("shares its page on the website, and opens it", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await show(<ArticleScreen />);
    await press("article-share");
    expect(share).toHaveBeenCalledWith({
      title: "Getting started",
      message: "https://monimata.ng/guides/account-setup/",
    });
    await press("article-website");
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://monimata.ng/guides/account-setup/",
    );
  });

  test("one the app doesn't have opens on the website instead", async () => {
    router.params = { slug: "news", section: "blog" };
    await show(<ArticleScreen />);
    await fireEvent.press(await screen.findByText("Open on the website"));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://monimata.ng/blog/news/",
    );
  });

  test("a video plays in the article once it's tapped", async () => {
    article.body = [
      { type: "video", youtube_id: "abcdefghijk", caption: "A tour" },
    ];
    await show(<ArticleScreen />);
    await fireEvent.press(await screen.findByLabelText("Play video: A tour"));
    const player = screen.getByTestId("video-player");
    expect(player.props.source.html).toContain(
      "youtube-nocookie.com/embed/abcdefghijk",
    );
    // YouTube's own links leave the app; the player's frame doesn't.
    const load = player.props.onShouldStartLoadWithRequest as (
      request: object,
    ) => boolean;
    expect(
      load({
        url: "https://www.youtube-nocookie.com/embed/x",
        isTopFrame: false,
      }),
    ).toBe(true);
    expect(
      load({ url: "https://www.youtube.com/watch?v=x", isTopFrame: true }),
    ).toBe(false);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://www.youtube.com/watch?v=x",
    );

    // Its picture stays until YouTube has drawn something.
    expect(screen.getByLabelText("Loading the video")).toBeTruthy();
    await fireEvent(player, "loadEnd");
    expect(screen.queryByLabelText("Loading the video")).toBeNull();

    await fireEvent(player, "error");
    expect(await screen.findByText(/The video didn't load/)).toBeTruthy();
    expect(screen.getByTestId("video-play")).toBeTruthy();
  });
});

describe("An article opened by a link", () => {
  beforeEach(() => {
    router.params = { slug: article.slug };
  });

  test.each([
    ["the welcome", "onboarding"],
    ["the app, signed in,", "(app)"],
  ])("has %s behind it when nothing else is", async (_, name) => {
    router.canGoBack = false;
    router.routeNames = [name, "help/[slug]"];
    await show(<ArticleScreen />);
    expect(router.calls).toEqual([
      [
        "dispatch",
        expect.objectContaining({
          payload: expect.objectContaining({
            index: 1,
            routes: [{ name }, { name: "this" }],
          }),
        }),
      ],
    ]);
  });

  test("keeps the screen it was opened over", async () => {
    await show(<ArticleScreen />);
    expect(router.calls).toEqual([]);
  });
});

describe("A video's page", () => {
  beforeEach(() => {
    help.videos = [video("v1", "A tour")];
    router.params = { id: "v1" };
  });

  test("plays it at once, and shares it", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await show(<VideoScreen />);
    expect(await screen.findByTestId("video-player")).toBeTruthy();
    expect(screen.getByRole("header", { name: "A tour" })).toBeTruthy();
    await press("video-share");
    expect(share).toHaveBeenCalledWith({
      title: "A tour",
      message: "https://youtu.be/abcdefghijk",
    });
    await press("video-youtube");
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://youtu.be/abcdefghijk",
    );
  });

  test("offline, it asks for a connection, and plays once there's one", async () => {
    await queryClient.prefetchQuery(apiQuery("/help"));
    onlineManager.setOnline(false);
    await show(<VideoScreen />);
    expect(await screen.findByText(/The video didn't load/)).toBeTruthy();
    expect(screen.queryByTestId("video-player")).toBeNull();

    await act(async () => onlineManager.setOnline(true));
    await press("video-play");
    expect(screen.getByTestId("video-player")).toBeTruthy();
  });

  test("says so when it's gone", async () => {
    router.params = { id: "old" };
    await show(<VideoScreen />);
    expect(
      await screen.findByText("This video isn't here any more"),
    ).toBeTruthy();
  });
});

describe("The way to the first guide", () => {
  const Probe = () => {
    const { label, onPress } = useGettingStarted();
    return <Text onPress={onPress}>{label}</Text>;
  };

  test("says Watch only once it has a video", async () => {
    await show(<Probe />);
    await fireEvent.press(await screen.findByText("Read how it works"));
    expect(router.calls).toEqual([opened("account-setup")]);

    help.sections[0]!.articles[0]!.has_video = true;
    await queryClient.invalidateQueries();
    expect(await screen.findByText("Watch how it works")).toBeTruthy();
  });
});

describe("The website's links", () => {
  test.each([
    [
      "https://monimata.ng/guides/email-setup/",
      "/help/email-setup?section=guides",
    ],
    [
      "https://www.monimata.ng/blog/a-post?utm=x#top",
      "/help/a-post?section=blog",
    ],
    // Not articles.
    ["https://monimata.ng/guides/", null],
    ["https://monimata.ng/a/b/c", null],
    ["https://monimata.ng.evil.example/a/b", null],
    ["/add-transaction", null],
  ])("%s", (link, goesTo) => {
    expect(routeOf(link)).toBe(goesTo);
  });
});
