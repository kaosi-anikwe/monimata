// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ScrollView, Share, StyleSheet, View } from "react-native";

import {
  EmptyState,
  headerActions,
  layout,
  ListGroup,
  ListRow,
  space,
  stackHeader,
  Text,
  useTheme,
} from "@/ui";

import { useHelp } from "../api/help";
import { LoadState } from "../components/LoadState";
import { Video } from "../components/Video";
import { youtubePage } from "../youtube";

/** A video from Help, playing, with what it's about under it. */
export function VideoScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const help = useHelp();
  const video = help.data?.videos.find((v) => v.id === id);
  const page = video && youtubePage(video.youtube_id);

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, ""),
          ...headerActions(
            colors,
            video && page
              ? [
                  {
                    icon: "share",
                    accessibilityLabel: "Share",
                    onPress: () =>
                      void Share.share({ title: video.title, message: page }),
                    testID: "video-share",
                  },
                ]
              : [],
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID="video"
      >
        {video && page ? (
          <>
            <Video
              youtubeId={video.youtube_id}
              title={video.title}
              caption={null}
              plays
            />
            <View style={styles.words}>
              <Text variant="titleLargeEmphasized" accessibilityRole="header">
                {video.title}
              </Text>
              {video.description ? (
                <Text variant="bodyLarge" tone="secondary">
                  {video.description}
                </Text>
              ) : null}
            </View>
            <ListGroup>
              <ListRow
                title="Open in YouTube"
                accessory="external"
                onPress={() => void WebBrowser.openBrowserAsync(page)}
                testID="video-youtube"
              />
            </ListGroup>
          </>
        ) : help.data ? (
          <EmptyState
            title="This video isn't here any more"
            action={{ label: "Go back", onPress: () => router.back() }}
            framed={false}
          />
        ) : (
          <LoadState query={help} title="This video didn't load" />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  words: { gap: space[2] },
});
