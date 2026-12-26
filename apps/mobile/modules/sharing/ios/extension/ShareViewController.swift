// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import SwiftUI
import UIKit
import UniformTypeIdentifiers

/**
 MoniMata in the share sheet. It sends what's shared, says so on a small card
 over the app the user shared from, and goes away. The API then says in a push
 what came of each file.
 */
@objc(ShareViewController)
final class ShareViewController: UIViewController {
  private let status = Status()

  override func viewDidLoad() {
    super.viewDidLoad()
    // iOS puts this on a sheet of its own. Only the card shows.
    view.backgroundColor = .clear
    let card = UIHostingController(
      rootView: Card(
        status: status,
        tryAgain: { [weak self] in self?.send() },
        close: { [weak self] in self?.close() }
      )
    )
    card.view.backgroundColor = .clear
    card.view.frame = view.bounds
    card.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addChild(card)
    view.addSubview(card.view)
    card.didMove(toParent: self)
    send()
  }

  private func send() {
    status.now = .sending
    let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
    let files = items.flatMap { $0.attachments ?? [] }
    // It goes on for a while if the user swipes the card away.
    let time = ExtraTime()
    Task {
      let outcome = await Sender.send(files)
      time.end()
      status.now = outcome
      UIAccessibility.post(notification: .announcement, argument: outcome.words)
      guard case .sent = outcome else {
        UINotificationFeedbackGenerator().notificationOccurred(.error)
        return
      }
      UINotificationFeedbackGenerator().notificationOccurred(.success)
      // Long enough to read, and longer for VoiceOver to say it.
      let seconds: UInt64 = UIAccessibility.isVoiceOverRunning ? 3 : 1
      try? await Task.sleep(nanoseconds: seconds * 1_200_000_000)
      close()
    }
  }

  private func close() {
    extensionContext?.completeRequest(returningItems: nil)
  }
}

// MARK: - Sending

enum Outcome {
  case sending
  case sent(String)
  /** `again` when trying again could work. */
  case failed(String, again: Bool)

  var words: String {
    switch self {
    case .sending: return "Sending to MoniMata"
    case .sent(let words), .failed(let words, _): return words
    }
  }
}

private enum Sender {
  /** What the API takes. */
  static let mostBytes = 5 * 1024 * 1024
  static let types: [UTType] = [.pdf, .png, .jpeg, .webP]

  static let signIn = Outcome.failed(
    "Open MoniMata and sign in, then share it again.", again: false)

  static func send(_ files: [NSItemProvider]) async -> Outcome {
    guard let pass = UploadPass.kept, let url = URL(string: pass.address) else {
      return signIn
    }
    var sent = 0
    var problem: Outcome?
    for file in files {
      guard let content = await content(of: file) else {
        problem = .failed("MoniMata couldn't open that file.", again: false)
        continue
      }
      guard content.count <= mostBytes else {
        problem = .failed("MoniMata takes files up to 5 MB.", again: false)
        continue
      }
      if let refused = await upload(content, to: url, with: pass.pass) {
        problem = refused
        // The rest would go the same way.
        break
      }
      sent += 1
    }
    if sent == files.count, sent > 0 {
      return .sent(sent == 1 ? "Sent to MoniMata" : "\(sent) files sent to MoniMata")
    }
    // Trying again would send these twice.
    if sent > 0 {
      return .failed("\(sent) of \(files.count) files sent to MoniMata.", again: false)
    }
    return problem ?? .failed("MoniMata couldn't open that file.", again: false)
  }

  /** Nil when the API took it. */
  private static func upload(_ content: Data, to url: URL, with pass: String) async -> Outcome? {
    var request = URLRequest(url: url, timeoutInterval: 60)
    request.httpMethod = "POST"
    request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
    request.setValue(pass, forHTTPHeaderField: "X-Upload-Pass")
    do {
      let (_, response) = try await URLSession.shared.upload(for: request, from: content)
      switch (response as? HTTPURLResponse)?.statusCode ?? 0 {
      case 200..<300: return nil
      case 401: return signIn
      default: return .failed("Something went wrong on our side.", again: true)
      }
    } catch let error as URLError where error.code == .notConnectedToInternet {
      return .failed("You're offline.", again: true)
    } catch {
      return .failed("MoniMata couldn't be reached.", again: true)
    }
  }

  private static func content(of file: NSItemProvider) async -> Data? {
    let known = file.registeredTypeIdentifiers.first { identifier in
      types.contains { UTType(identifier) == $0 }
    }
    if let known {
      return await withCheckedContinuation { done in
        _ = file.loadDataRepresentation(forTypeIdentifier: known) { data, _ in
          done.resume(returning: data)
        }
      }
    }
    // Another kind of picture, such as an iPhone photo's HEIC.
    guard file.canLoadObject(ofClass: UIImage.self) else { return nil }
    return await withCheckedContinuation { done in
      _ = file.loadObject(ofClass: UIImage.self) { image, _ in
        done.resume(returning: (image as? UIImage)?.jpegData(compressionQuality: 0.9))
      }
    }
  }
}

/** Asks iOS to let the sending finish once the card is gone. */
private final class ExtraTime {
  private let ended = DispatchSemaphore(value: 0)

  init() {
    ProcessInfo.processInfo.performExpiringActivity(withReason: "Sending to MoniMata") {
      [ended] isOver in
      // iOS keeps the extension going for as long as this waits, and calls it
      // again when the time is up.
      if isOver { ended.signal() } else { ended.wait() }
    }
  }

  func end() {
    ended.signal()
  }
}

// MARK: - The card

@MainActor
private final class Status: ObservableObject {
  @Published var now = Outcome.sending
}

private struct Card: View {
  @ObservedObject var status: Status
  let tryAgain: () -> Void
  let close: () -> Void

  /** The brand's green on light, and its lime on dark. */
  private static let brand = Color(
    UIColor { traits in
      traits.userInterfaceStyle == .dark
        ? UIColor(red: 0.659, green: 0.878, blue: 0.388, alpha: 1)
        : UIColor(red: 0.176, green: 0.416, blue: 0.176, alpha: 1)
    }
  )

  var body: some View {
    VStack(spacing: 16) {
      switch status.now {
      case .sending:
        ProgressView().controlSize(.large)
      case .sent:
        symbol("checkmark.circle.fill", Self.brand)
      case .failed:
        symbol("exclamationmark.circle.fill", .orange)
      }
      Text(status.now.words)
        .font(.headline)
        .multilineTextAlignment(.center)
      if case .failed(_, let again) = status.now {
        HStack(spacing: 12) {
          Button("Close", action: close).buttonStyle(.bordered)
          if again {
            Button("Try again", action: tryAgain).buttonStyle(.borderedProminent)
          }
        }
        .controlSize(.large)
      }
    }
    .tint(Self.brand)
    .padding(24)
    .frame(minWidth: 220, maxWidth: 320)
    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .animation(.easeOut(duration: 0.2), value: status.now.words)
  }

  private func symbol(_ name: String, _ color: Color) -> some View {
    Image(systemName: name)
      .font(.system(size: 44))
      .foregroundStyle(color)
      .accessibilityHidden(true)
  }
}
