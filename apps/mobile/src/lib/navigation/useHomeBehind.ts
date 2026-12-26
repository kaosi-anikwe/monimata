// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCanGoBack, useNavigation } from "expo-router";
import {
  CommonActions,
  type NavigationProp,
  type ParamListBase,
} from "expo-router/react-navigation";
import { useEffect } from "react";

/**
 * Keeps a way on into MoniMata behind a page anyone can open: a link can open
 * the app on an article or an invite with nothing under it, and signing out or
 * subscribing takes away the screen that was. This puts the app there, or the
 * welcome for someone who's signed out, for the arrow, the swipe and the Back
 * button to go to.
 */
export function useHomeBehind() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const canGoBack = useCanGoBack();
  useEffect(() => {
    if (canGoBack) return;
    const state = navigation.getState();
    // The root layout has only one of the two at a time.
    const name = state.routeNames.includes("(app)") ? "(app)" : "onboarding";
    navigation.dispatch(
      CommonActions.reset({
        ...state,
        index: state.routes.length,
        routes: [{ name }, ...state.routes],
      }),
    );
  }, [navigation, canGoBack]);
}
