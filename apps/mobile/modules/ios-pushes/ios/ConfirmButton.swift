// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoNotifications
import Foundation
import UIKit
import UserNotifications

/**
 Sends a push's Confirm from here, whether or not the app is open. JavaScript
 could, but with the app closed all of it has to start first, and
 expo-notifications tells iOS it's done with the button at once, so iOS may
 pause the app before the answer is sent. This sends it straight away, and asks
 iOS for the time. The pass in the push stands in for the sign-in, which only
 the JavaScript has.
 */
final class ConfirmButton: NotificationDelegate {
  static let shared = ConfirmButton()

  static var address: String? {
    get { UserDefaults.standard.string(forKey: "ng.monimata.pushes.confirm") }
    set { UserDefaults.standard.set(newValue, forKey: "ng.monimata.pushes.confirm") }
  }

  /** True when it's ours: the app's JavaScript then never has to answer it. */
  func didReceive(
    _ response: UNNotificationResponse,
    completionHandler: @escaping () -> Void
  ) -> Bool {
    let push = response.notification.request
    guard
      response.actionIdentifier == "confirm",
      let pass = Self.data(of: push)["confirm_pass"] as? String
    else {
      return false
    }
    let time = BackgroundTime()
    send(pass) { problem in
      guard let problem else {
        // iOS has taken the push away already.
        return time.end()
      }
      self.showAgain(push, saying: problem) { time.end() }
    }
    return true
  }

  private enum Problem {
    /** It may work in a moment. */
    case tryAgain(String)
    /** It won't from here: the pass is too old, or something has changed. */
    case openApp

    var words: String {
      switch self {
      case .tryAgain(let words): return words
      case .openApp: return "Open MoniMata to review it."
      }
    }
  }

  private func send(_ pass: String, done: @escaping (Problem?) -> Void) {
    guard
      let address = Self.address,
      let url = URL(string: address),
      let body = try? JSONSerialization.data(withJSONObject: ["confirm_pass": pass])
    else {
      return done(.openApp)
    }
    // iOS gives about 30 seconds in all.
    var request = URLRequest(url: url, timeoutInterval: 20)
    request.httpMethod = "POST"
    request.httpBody = body
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    URLSession.shared.dataTask(with: request) { _, response, error in
      let status = (response as? HTTPURLResponse)?.statusCode
      switch status {
      case .some(200..<300):
        done(nil)
      case .some(429), .some(500...):
        done(.tryAgain("Something went wrong on our side. Try again in a moment."))
      case .some:
        done(.openApp)
      case nil where (error as? URLError)?.code == .notConnectedToInternet:
        done(.tryAgain("You're offline. Connect to the internet and try again."))
      case nil:
        done(.tryAgain("Can't reach MoniMata right now. Try again in a moment."))
      }
    }.resume()
  }

  /** Puts the push back, saying why, with Confirm when it's worth another try. */
  private func showAgain(
    _ push: UNNotificationRequest,
    saying problem: Problem,
    done: @escaping () -> Void
  ) {
    let content = UNMutableNotificationContent()
    content.title = push.content.title
    content.body = "Not confirmed. \(problem.words)"
    content.threadIdentifier = push.content.threadIdentifier
    // Where expo-notifications reads it for a push that the phone shows itself.
    content.userInfo = Self.data(of: push)
    if case .tryAgain = problem {
      content.categoryIdentifier = push.content.categoryIdentifier
    }
    UNUserNotificationCenter.current().add(
      UNNotificationRequest(identifier: push.identifier, content: content, trigger: nil)
    ) { _ in done() }
  }

  /** What the API put in it. Expo's servers send that under "body". */
  static func data(of push: UNNotificationRequest) -> [AnyHashable: Any] {
    let info = push.content.userInfo
    return push.trigger is UNPushNotificationTrigger
      ? info["body"] as? [AnyHashable: Any] ?? [:]
      : info
  }
}

/** Keeps the app running in the background until it's ended, or iOS ends it. */
private final class BackgroundTime {
  private var task = UIBackgroundTaskIdentifier.invalid

  init() {
    task = UIApplication.shared.beginBackgroundTask(withName: "confirm-push") {
      self.end()
    }
  }

  func end() {
    DispatchQueue.main.async {
      guard self.task != .invalid else { return }
      UIApplication.shared.endBackgroundTask(self.task)
      self.task = .invalid
    }
  }
}
