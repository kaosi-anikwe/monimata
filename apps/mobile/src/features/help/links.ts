// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { siteUrl } from "@/lib/config";

/** Articles other screens lead to, by their names in Sanity. */
export const GETTING_STARTED = "account-setup";
export const ALERTS_GUIDE = "email-setup";

export const articleHref = (slug: string, section?: string) => ({
  pathname: "/help/[slug]" as const,
  params: section ? { slug, section } : { slug },
});

/**
 * The article a link on the website goes to, or null for any other link:
 * `https://monimata.ng/guides/email-setup/` is `email-setup` in `guides`. Only
 * articles have an address of two parts.
 */
export function articleAt(
  link: string,
): { section: string; slug: string } | null {
  const [, path] =
    /^https:\/\/(?:www\.)?monimata\.ng(\/[^?#]*)/.exec(link) ?? [];
  const [section, slug, ...rest] = (path ?? "").split("/").filter(Boolean);
  if (!section || !slug || rest.length > 0) return null;
  return { section, slug };
}

/** An article's place on the website, when the app doesn't have it. */
export const onWebsite = (slug: string, section: string) =>
  `${siteUrl}/${section}/${slug}/`;

/** Where the app shows a link to one of the website's articles, or null. */
export function routeOf(link: string): string | null {
  const article = articleAt(link);
  if (!article) return null;
  const { slug, section } = article;
  return `/help/${encodeURIComponent(slug)}?section=${encodeURIComponent(section)}`;
}
