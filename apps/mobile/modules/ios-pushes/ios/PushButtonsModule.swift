// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore

public class PushButtonsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PushButtons")

    // The app says where at each start; it's kept for when only this code runs.
    Function("confirmAt") { (address: String) in
      ConfirmButton.address = address
    }
  }
}
