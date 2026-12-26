// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Bell01 } from "@untitledui/icons/Bell01";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { IconButton } from "@/ui";

import { refreshNudges, useUnreadCounts } from "../api/nudges";

/**
 * The bell in the Plan header: opens the Nudges page. A dot shows while
 * anything is unread, and the bell rings once when more arrive.
 */
export function NudgesBell() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data } = useUnreadCounts();
  const unread = data ? data.nudges + data.updates : 0;

  // Read again whenever the Plan comes into view.
  useFocusEffect(
    useCallback(() => {
      void refreshNudges(queryClient);
    }, [queryClient]),
  );

  // Rings when the count goes up, not when it first loads.
  const [rings, setRings] = useState(0);
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    if (previous.current !== null && unread > previous.current) {
      setRings((n) => n + 1);
    }
    previous.current = unread;
  }, [data, unread]);

  return (
    <IconButton
      icon={Bell01}
      dot={unread > 0}
      ringKey={rings}
      accessibilityLabel={unread > 0 ? `Nudges, ${unread} unread` : "Nudges"}
      onPress={() => router.push("/nudges")}
      testID="nudges-bell"
    />
  );
}
