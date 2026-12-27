// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore
import ExpoNotifications
import UIKit
import UserNotifications

public class PushButtonsSubscriber: ExpoAppDelegateSubscriber {
  // iOS hands over the pressed button as soon as the app has launched.
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    NotificationCenterManager.shared.addDelegate(ConfirmButton.shared)
    return true
  }

  // Somebody in the plan has acted on what these pushes are about, so they go,
  // whether or not the app is open.
  public func application(
    _ application: UIApplication,
    didReceiveRemoteNotification userInfo: [AnyHashable: Any],
    fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
  ) {
    // On screen, the app hears of changes by itself.
    let widgets = application.applicationState == .active ? nil : Arrivals.shared
    // Expo's servers send what the API put in a push under "body".
    guard
      let data = userInfo["body"] as? [AnyHashable: Any],
      data["kind"] as? String == "withdraw",
      let tags = data["tags"] as? [String]
    else {
      guard let widgets else { return completionHandler(.noData) }
      return widgets.arrived(then: completionHandler)
    }
    let center = UNUserNotificationCenter.current()
    center.getDeliveredNotifications { shown in
      let theirs = shown.map(\.request).filter { push in
        guard let tag = ConfirmButton.data(of: push)["tag"] as? String else { return false }
        return tags.contains(tag)
      }
      center.removeDeliveredNotifications(withIdentifiers: theirs.map(\.identifier))
      // They go in the background: this answers once they have, and iOS may
      // pause the app as soon as it's told we're done.
      center.getDeliveredNotifications { _ in
        guard let widgets else { return completionHandler(.newData) }
        widgets.arrived(then: completionHandler)
      }
    }
  }
}
