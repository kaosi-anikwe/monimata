// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** A video's own page, to share or to open outside the app. */
export const youtubePage = (id: string) => `https://youtu.be/${id}`;

/** Its pictures. YouTube makes the large one only of an HD video. */
export const picturesOf = (id: string) => ({
  large: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
  small: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
});
