// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useNavigation, useRoute } from "expo-router";
import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

import { useSession } from "../auth/session";

/**
 * A tab of the plan that's open. Opening another plan starts the tab afresh: it
 * stays mounted then, and a search, a chosen account or an open sheet belongs
 * to the plan it was in. The selected tab does so at once, also under a page
 * that's over the tabs. The others wait until they're next shown, since
 * drawing all four together holds the app up.
 */
export function PerPlan({ children }: { children: ReactNode }) {
  const planId = useSession((state) => state.planId);
  const navigation = useNavigation();
  const { key } = useRoute();
  const [drawn, setDrawn] = useState(planId);

  // Before the screen is painted, so the selected tab is never seen empty.
  useLayoutEffect(() => {
    const draw = () => {
      const tabs = navigation.getState();
      if (tabs?.routes[tabs.index]?.key === key) setDrawn(planId);
    };
    draw();
    return navigation.addListener("focus", draw);
  }, [navigation, key, planId]);

  return drawn === planId ? <Fragment key={planId}>{children}</Fragment> : null;
}
