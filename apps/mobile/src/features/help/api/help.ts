// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useQuery } from "@tanstack/react-query";

import { apiQuery } from "@/lib/api/client";

/** The guides, posts and questions. Kept on the phone, as all queries are. */
export const useHelp = () => useQuery(apiQuery("/help"));

/** One article, whole. It opens without a connection once it has been read. */
export const useArticle = (slug: string) =>
  useQuery(apiQuery("/help/articles/{slug}", { params: { path: { slug } } }));
