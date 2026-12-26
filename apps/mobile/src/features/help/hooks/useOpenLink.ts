// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";

import { articleAt, articleHref } from "../links";

/** Opens a link in an article: another article here, anything else outside. */
export function useOpenLink() {
  const router = useRouter();
  return (link: string) => {
    const article = articleAt(link);
    if (article) router.push(articleHref(article.slug, article.section));
    // Rejects when the phone has no email app, which says so itself.
    else if (link.startsWith("mailto:")) Linking.openURL(link).catch(() => {});
    else void WebBrowser.openBrowserAsync(link);
  };
}
