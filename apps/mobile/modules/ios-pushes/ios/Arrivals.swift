// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import UIKit
import WidgetKit

/// Pushes that arrive with the app in the background, for the app's JavaScript
/// to read the widgets' figures again. iOS gives an app about 30 seconds for
/// each, and pauses it once it's told that's done.
final class Arrivals {
  static let shared = Arrivals()

  private static let limit: TimeInterval = 25

  // Everything here runs on the main queue.
  private var listener: (() -> Void)?
  private var waiting: [(UIBackgroundFetchResult) -> Void] = []
  /// Reads the listener hasn't said are done.
  private var reading = 0
  private var round = 0

  /// A push may have started the app, so one can arrive before anyone listens.
  func listen(_ listener: (() -> Void)?) {
    DispatchQueue.main.async {
      self.listener = listener
      if !self.waiting.isEmpty { self.read() }
    }
  }

  func arrived(then completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
    WidgetCenter.shared.getCurrentConfigurations { widgets in
      DispatchQueue.main.async {
        guard case .success(let shown) = widgets, !shown.isEmpty else {
          return completionHandler(.noData)
        }
        self.waiting.append(completionHandler)
        // One being read already may have missed this one, so it's read again.
        self.read()
        self.round += 1
        let round = self.round
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.limit) {
          if round == self.round { self.finish(.failed) }
        }
      }
    }
  }

  func done() {
    DispatchQueue.main.async {
      self.reading = max(0, self.reading - 1)
      if self.reading == 0 { self.finish(.newData) }
    }
  }

  private func read() {
    guard let listener else { return }
    reading += 1
    listener()
  }

  private func finish(_ result: UIBackgroundFetchResult) {
    let handlers = waiting
    waiting = []
    reading = 0
    handlers.forEach { $0(result) }
  }
}
