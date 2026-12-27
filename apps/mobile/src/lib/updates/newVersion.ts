// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Getting a newer version of the app: where it comes from, and whether there
 * is one. The stores update most phones by themselves, so this only offers it.
 */
import { useQuery } from "@tanstack/react-query";
import { requireOptionalNativeModule } from "expo";
import * as Updates from "expo-updates";
import { Linking, Platform } from "react-native";

import { appVersion, sourceUrl } from "../config";

const ANDROID_ID = "ng.monimata";
const APPLE_ID = "6784310745";

type Source = { name: string; url: string };

/**
 * Where this copy of the app came from. A testers' copy from GitHub is signed
 * differently, so a store can't update it.
 */
export function appSource(): Source {
  if (Updates.channel === "github-release") {
    return { name: "GitHub", url: `${sourceUrl}/releases` };
  }
  return Platform.OS === "ios"
    ? {
        name: "the App Store",
        url: `https://apps.apple.com/app/id${APPLE_ID}`,
      }
    : {
        name: "Google Play",
        url: `https://play.google.com/store/apps/details?id=${ANDROID_ID}`,
      };
}

export function getNewVersion(): void {
  void Linking.openURL(appSource().url).catch(() => {});
}

const play = requireOptionalNativeModule<{
  hasNewVersion(): Promise<boolean>;
}>("PlayUpdates");

/** Whether `version` comes after `than`: "0.10.0" after "0.9.1". */
export function isLater(version: string, than: string): boolean {
  const a = version.split(".").map(Number);
  const b = than.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

async function hasNewVersion(): Promise<boolean> {
  if (Platform.OS === "android") return (await play?.hasNewVersion()) ?? false;
  const response = await fetch(
    `https://itunes.apple.com/lookup?id=${APPLE_ID}&country=ng`,
  );
  if (!response.ok) return false;
  const { results } = (await response.json()) as {
    results?: { version?: string }[];
  };
  const latest = results?.[0]?.version;
  return latest !== undefined && isLater(latest, appVersion);
}

/** Whether the store has a newer version. False until it says so. */
export function useNewVersion(): boolean {
  const { data } = useQuery({
    // By version, so an answer from before an update isn't used after it.
    queryKey: ["new-version", appVersion],
    queryFn: hasNewVersion,
    retry: false,
    meta: { persist: false },
  });
  return data ?? false;
}
