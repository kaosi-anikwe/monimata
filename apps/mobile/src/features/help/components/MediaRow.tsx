// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ComponentProps } from "react";

import { ListRow, useStacked } from "@/ui";

import { Cover } from "./Cover";

type Props = Omit<ComponentProps<typeof Cover>, "size"> & {
  title: string;
  /** How long it takes ("4 min read"). */
  meta?: string;
  onPress: () => void;
  testID?: string;
};

/** An article or a video in a list, with its picture. */
export function MediaRow({ title, meta, onPress, testID, ...cover }: Props) {
  // At large text the title needs the width more than the picture does.
  const stacked = useStacked();
  return (
    <ListRow
      title={title}
      subtitle={meta}
      leading={stacked ? undefined : <Cover {...cover} size="row" />}
      onPress={onPress}
      testID={testID}
    />
  );
}
