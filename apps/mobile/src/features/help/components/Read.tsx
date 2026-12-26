// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Help, HelpArticleSummary } from "@monimata/shared-types";
import { useRouter } from "expo-router";

import { ListGroup } from "@/ui";

import { articleHref } from "../links";
import { Lead } from "./Lead";
import { MediaRow } from "./MediaRow";

/** The guides, led by the one to start with, then the blog's posts. */
export function Read({ sections }: Pick<Help, "sections">) {
  const router = useRouter();
  const [first, ...others] = sections;
  const [lead, ...rest] = first?.articles ?? [];
  if (!first || !lead) return null;

  const shared = (article: HelpArticleSummary) => ({
    title: article.title,
    meta: `${article.minutes} min read`,
    onPress: () => router.push(articleHref(article.slug)),
    testID: `article-${article.slug}`,
  });
  return (
    <>
      <Lead
        {...shared(lead)}
        body={lead.excerpt}
        source={lead.cover?.large ?? null}
      />
      {[{ ...first, articles: rest }, ...others].map((section) =>
        section.articles.length > 0 ? (
          <ListGroup key={section.title} title={section.title}>
            {section.articles.map((article) => (
              <MediaRow
                key={article.slug}
                {...shared(article)}
                source={article.cover?.small ?? null}
              />
            ))}
          </ListGroup>
        ) : null,
      )}
    </>
  );
}
