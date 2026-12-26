// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import * as WebBrowser from "expo-web-browser";
import { StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

import { appPlatform, siteUrl } from "@/lib/config";

/**
 * YouTube's own player, the one web page in the app. It starts as soon as it's
 * drawn, so draw it once someone has asked to watch.
 */
export function Player({
  youtubeId,
  onReady,
  onFail,
}: {
  youtubeId: string;
  /** YouTube's frame has drawn. Until then this is only black. */
  onReady: () => void;
  onFail: () => void;
}) {
  return (
    <WebView
      source={{ html: page(youtubeId), baseUrl: siteUrl }}
      // YouTube refuses a page that doesn't say where it is, which `baseUrl`
      // does. Its links leave the app.
      onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
        const own =
          isTopFrame === false ||
          url.startsWith(siteUrl) ||
          url.startsWith("about:");
        if (!own) void WebBrowser.openBrowserAsync(url);
        return own;
      }}
      setSupportMultipleWindows={false}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      scrollEnabled={false}
      onLoadEnd={onReady}
      onError={onFail}
      style={styles.web}
      testID="video-player"
    />
  );
}

/**
 * No full screen on an iPhone: on closing it, iOS leaves every header's back
 * button out of place until the app is reopened. A video's page opens YouTube.
 */
const fullScreen = appPlatform === "ios" ? 0 : 1;

const page = (youtubeId: string) => `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style>
<iframe src="https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1&rel=0&fs=${fullScreen}"
  allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen
  referrerpolicy="strict-origin-when-cross-origin"></iframe>`;

const styles = StyleSheet.create({ web: { backgroundColor: "#000" } });
