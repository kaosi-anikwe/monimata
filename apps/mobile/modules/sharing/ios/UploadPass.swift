// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import Foundation

/**
 What stands in for a sign-in, which only the app's JavaScript has: it lets the
 phone give MoniMata a file, and nothing else. `address` is where to send it, and
 `until` when the pass stops working, in milliseconds.

 The app and its share extension are separate programs, so this is kept in the
 App Group they're both in. Both are built with this file.
 */
struct UploadPass: Codable {
  let address: String
  let pass: String
  let until: Double

  private static let key = "upload-pass"
  private static var group: UserDefaults? { UserDefaults(suiteName: "group.ng.monimata") }

  /** The one the app left, unless it has run out. */
  static var kept: UploadPass? {
    guard
      let data = group?.data(forKey: key),
      let kept = try? JSONDecoder().decode(UploadPass.self, from: data),
      Date().timeIntervalSince1970 * 1000 < kept.until
    else {
      return nil
    }
    return kept
  }

  func keep() {
    Self.group?.set(try? JSONEncoder().encode(self), forKey: Self.key)
  }

  static func forget() {
    group?.removeObject(forKey: key)
  }
}
