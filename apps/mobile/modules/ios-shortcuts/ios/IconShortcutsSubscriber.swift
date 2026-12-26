// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore
import UIKit

/**
 Opens what the user picked from the app icon's menu (`plugins/withShortcuts`).
 Android's shortcuts are links, which the app follows by itself. iOS hands over
 the item instead, and only to native code, so this follows the link it carries.
 */
public class IconShortcutsSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard
      let address = shortcutItem.userInfo?["url"] as? String,
      let url = URL(string: address)
    else {
      return completionHandler(false)
    }
    // When it starts the app: the router asks for the link it was opened with.
    _ = ExpoAppDelegateSubscriberManager.application(application, open: url, options: [:])
    // When the app is running: what React Native's Linking listens for.
    NotificationCenter.default.post(
      name: Notification.Name("RCTOpenURLNotification"),
      object: nil,
      userInfo: ["url": address]
    )
    completionHandler(true)
  }
}
