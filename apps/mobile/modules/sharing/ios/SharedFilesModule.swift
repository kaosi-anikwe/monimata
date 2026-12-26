// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore

/** The app leaves its upload pass here for the share extension, and takes it back. */
public class SharedFilesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SharedFiles")

    Function("keepPass") { (address: String, pass: String, until: Double) in
      UploadPass(address: address, pass: pass, until: until).keep()
    }

    Function("forgetPass") {
      UploadPass.forget()
    }
  }
}
