// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { LinkExternal01 } from "@untitledui/icons/LinkExternal01";
import { StyleSheet } from "react-native";

import { useWaiting } from "@/features/transactions/waiting";
import { useUpgradeRequired } from "@/lib/api/upgrade";
import { appSource, getNewVersion } from "@/lib/updates/newVersion";
import { Button, Cover, space } from "@/ui";

import { Backdrop, Mark } from "./CoverMark";

/**
 * Hides the app once the API says this version is too old for it, and leads to
 * the new one. Mounted once, over everything.
 */
export function UpgradeCover() {
  const required = useUpgradeRequired((state) => state.required);
  // One the API refused stays until the user changes it.
  const waiting = useWaiting(
    (state) => state.items.filter((item) => !item.problem).length,
  );
  const kept =
    waiting === 0
      ? ""
      : waiting === 1
        ? " The transaction waiting on this phone will be sent after that."
        : ` The ${waiting} transactions waiting on this phone will be sent after that.`;
  return (
    <Cover visible={required} testID="upgrade">
      <Backdrop />
      <Mark
        title="Time to update MoniMata"
        detail={`This version is too old to keep working. Get the new one from ${appSource().name} to carry on.${kept}`}
      />
      <Button
        label="Update"
        icon={LinkExternal01}
        onPress={getNewVersion}
        style={styles.action}
        testID="upgrade-get"
      />
    </Cover>
  );
}

const styles = StyleSheet.create({
  action: { alignSelf: "stretch", marginBottom: space[4] },
});
