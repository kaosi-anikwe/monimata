// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore
import ExpoNotifications
import UIKit

public class PushButtonsSubscriber: ExpoAppDelegateSubscriber {
  // iOS hands over the pressed button as soon as the app has launched.
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    NotificationCenterManager.shared.addDelegate(ConfirmButton.shared)
    return true
  }
}
