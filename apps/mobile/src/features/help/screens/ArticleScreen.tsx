// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ScrollView, Share, StyleSheet, View } from "react-native";

import { ApiError } from "@/lib/api/errors";
import { useHomeBehind } from "@/lib/navigation/useHomeBehind";
import {
  EmptyState,
  headerActions,
  ListGroup,
  ListRow,
  space,
  stackHeader,
  Text,
  useTheme,
} from "@/ui";

import { useArticle, useHelp } from "../api/help";
import { Blocks } from "../components/Blocks";
import { LoadState } from "../components/LoadState";
import { onWebsite } from "../links";

/**
 * An article, drawn by the app from what the team wrote in Sanity. Open to
 * anyone, signed in or not: the website's links to its articles come here.
 */
export function ArticleScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { slug, section } = useLocalSearchParams<{
    slug: string;
    /** Where the website has it, when a link from there opened this. */
    section?: string;
  }>();
  useHomeBehind();
  const article = useArticle(slug);
  // Its title is known already when it's opened from Help.
  const known = useHelp()
    .data?.sections.flatMap((s) => s.articles)
    .find((a) => a.slug === slug);
  const title = article.data?.title ?? known?.title;
  const url = article.data?.url;
  const missing =
    article.error instanceof ApiError && article.error.status === 404;

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, ""),
          ...headerActions(
            colors,
            url
              ? [
                  {
                    icon: "share",
                    accessibilityLabel: "Share",
                    onPress: () => void Share.share({ title, message: url }),
                    testID: "article-share",
                  },
                ]
              : [],
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID="article"
      >
        {title ? (
          <Text
            variant="headlineSmallEmphasized"
            accessibilityRole="header"
            style={styles.title}
          >
            {title}
          </Text>
        ) : null}
        {article.data ? (
          <>
            <Blocks blocks={article.data.body} />
            <ListGroup style={styles.foot}>
              <ListRow
                title="Open on the website"
                accessory="external"
                onPress={() =>
                  void WebBrowser.openBrowserAsync(article.data.url)
                }
                testID="article-website"
              />
            </ListGroup>
          </>
        ) : missing ? (
          <EmptyState
            title="This article isn't in the app"
            action={
              section
                ? {
                    label: "Open on the website",
                    onPress: () =>
                      void WebBrowser.openBrowserAsync(
                        onWebsite(slug, section),
                      ),
                  }
                : { label: "Go back", onPress: () => router.back() }
            }
            framed={false}
            style={styles.missing}
          />
        ) : (
          <LoadState query={article} title="This article didn't load" />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Wider margins than a page of cards: this one is read, and its text has no
  // card around it. A line keeps to Material's 40 to 60 characters.
  content: {
    paddingHorizontal: space[6],
    paddingTop: space[2],
    paddingBottom: space[12],
  },
  title: { marginBottom: space[5] },
  foot: { marginTop: space[10] },
  missing: { marginTop: space[10] },
});
