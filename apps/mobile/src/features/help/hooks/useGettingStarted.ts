// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRouter } from "expo-router";

import { useHelp } from "../api/help";
import { articleHref, GETTING_STARTED } from "../links";

/**
 * The way to the guide a new user starts with. It says "Watch" once that guide
 * has a video, and "Read" until then.
 */
export function useGettingStarted(): { label: string; onPress: () => void } {
  const router = useRouter();
  const { data } = useHelp();
  const guide = data?.sections
    .flatMap((section) => section.articles)
    .find((article) => article.slug === GETTING_STARTED);
  return {
    label: guide?.has_video ? "Watch how it works" : "Read how it works",
    onPress: () => router.push(articleHref(GETTING_STARTED)),
  };
}
