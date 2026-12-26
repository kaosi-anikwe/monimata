// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { onlineManager } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { radius, space, Text } from "@/ui";

import { picturesOf } from "../youtube";
import { Caption } from "./Caption";
import { Cover } from "./Cover";
import { Player } from "./Player";

/**
 * A YouTube video that plays where it is. In an article its picture shows
 * until it's tapped, so reading costs nobody a player's worth of data.
 */
export function Video({
  youtubeId,
  caption,
  title = caption,
  plays = false,
}: {
  youtubeId: string;
  caption: string | null;
  /** What a screen reader calls it. */
  title?: string | null;
  /** Straight away, where opening the page was asking to watch. */
  plays?: boolean;
}) {
  const [state, setState] = useState<"still" | "playing" | "failed">(
    plays ? started : "still",
  );
  const [ready, setReady] = useState(false);
  const { large, small } = picturesOf(youtubeId);
  const play = () => {
    setReady(false);
    setState(started());
  };
  return (
    <View style={styles.figure}>
      {state === "playing" ? (
        <View style={styles.frame}>
          <Player
            youtubeId={youtubeId}
            onReady={() => setReady(true)}
            onFail={() => setState("failed")}
          />
          {ready ? null : (
            <View
              accessible
              accessibilityLabel="Loading the video"
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
              testID="video-loading"
            >
              <Cover
                source={large}
                placeholder={small}
                plays
                loading
                size="lead"
              />
            </View>
          )}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title ? `Play video: ${title}` : "Play video"}
          onPress={play}
          testID="video-play"
        >
          <Cover source={large} placeholder={small} plays size="lead" />
        </Pressable>
      )}
      {state === "failed" ? (
        <Text variant="bodySmall" tone="danger" style={styles.center}>
          The video didn&apos;t load. Check your connection and try again.
        </Text>
      ) : caption ? (
        <Caption>{caption}</Caption>
      ) : null}
    </View>
  );
}

/** Offline, YouTube's frame would only be black: it can't say it failed. */
const started = () => (onlineManager.isOnline() ? "playing" : "failed");

const styles = StyleSheet.create({
  figure: { gap: space[2] },
  frame: { aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: "hidden" },
  center: { textAlign: "center" },
});
