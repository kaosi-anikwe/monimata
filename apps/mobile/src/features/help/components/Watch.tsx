// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Help, HelpVideo } from "@monimata/shared-types";
import { useRouter } from "expo-router";

import { ListGroup } from "@/ui";

import { picturesOf } from "../youtube";
import { Lead } from "./Lead";
import { MediaRow } from "./MediaRow";

/** The videos, led by the latest. */
export function Watch({ videos }: Pick<Help, "videos">) {
  const router = useRouter();
  const [lead, ...rest] = videos;
  if (!lead) return null;

  const shared = ({ id, title }: HelpVideo) => ({
    title,
    plays: true,
    onPress: () =>
      router.push({ pathname: "/watch/[id]" as const, params: { id } }),
    testID: `video-${id}`,
  });
  const pictures = picturesOf(lead.youtube_id);
  return (
    <>
      <Lead
        {...shared(lead)}
        body={lead.description}
        source={pictures.large}
        placeholder={pictures.small}
      />
      {rest.length > 0 ? (
        <ListGroup title="More videos">
          {rest.map((video) => (
            <MediaRow
              key={video.id}
              {...shared(video)}
              source={picturesOf(video.youtube_id).small}
            />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}
