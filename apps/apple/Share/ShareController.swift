import AppKit
import OSLog
import UniformTypeIdentifiers

private let log = Logger(subsystem: "com.unite-collaboration.app", category: "share")

/// Unite in the share menu of a Mac. It asks nothing: it gives the files to the app, just as if somebody had dropped them onto its
/// icon, and the app does the rest, see Files.swift. It has no window, and never sends anything itself.
final class ShareController: NSViewController {
  /// Copies of what has no file of its own, such as a picture from Photos. The app makes its own copy of each.
  private static let folder = FileManager.default.temporaryDirectory.appending(path: "shared")

  override func loadView() { view = NSView(frame: .zero) }

  override func viewDidLoad() {
    super.viewDidLoad()
    let given = (extensionContext?.inputItems ?? []).compactMap { $0 as? NSExtensionItem }.flatMap { $0.attachments ?? [] }
    Task {
      var files: [URL] = []
      Self.tidy()
      for item in given { if let file = await Self.file(of: item) { files.append(file) } }
      if await Self.open(files) {
        extensionContext?.completeRequest(returningItems: nil)
      } else {
        extensionContext?.cancelRequest(withError: CocoaError(.fileReadUnknown))
      }
    }
  }

  /// What was shared an hour ago, the app has long taken.
  private static func tidy() {
    let old = Date(timeIntervalSinceNow: -3600)
    let folders = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.creationDateKey])
    for each in folders ?? [] {
      let made = try? each.resourceValues(forKeys: [.creationDateKey]).creationDate
      if (made ?? .distantPast) < old { try? FileManager.default.removeItem(at: each) }
    }
  }

  private static func file(of item: NSItemProvider) async -> URL? {
    // The file itself, if there is one: only that has its name.
    if item.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
      let file = await withCheckedContinuation { done in
        _ = item.loadObject(ofClass: URL.self) { url, _ in
          done.resume(returning: url.flatMap { $0.isFileURL ? copy($0, as: nil) : nil })
        }
      }
      if let file { return file }
    }
    guard let type = item.registeredTypeIdentifiers.first(where: { UTType($0)?.conforms(to: .data) == true }) else { return nil }
    let name = item.suggestedName
    return await withCheckedContinuation { done in
      // The system deletes its file as soon as this returns.
      _ = item.loadFileRepresentation(forTypeIdentifier: type) { url, _ in
        done.resume(returning: url.flatMap { copy($0, as: name) })
      }
    }
  }

  nonisolated private static func copy(_ url: URL, as name: String?) -> URL? {
    let isGranted = url.startAccessingSecurityScopedResource()
    defer { if isGranted { url.stopAccessingSecurityScopedResource() } }
    // One folder for each, so that the file keeps its name.
    let place = FileManager.default.temporaryDirectory.appending(path: "shared").appending(path: UUID().uuidString)
    let copy = place.appending(path: self.name(of: url, suggested: name))
    do {
      try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
      try FileManager.default.copyItem(at: url, to: copy)
      return copy
    } catch {
      // Never its name: that can say a lot.
      log.error("Could not copy a file: \((error as NSError).code)")
      return nil
    }
  }

  /// Photos and others say what it is called, but often without its ending.
  nonisolated private static func name(of url: URL, suggested: String?) -> String {
    guard let suggested = suggested?.replacingOccurrences(of: "/", with: "-"), !suggested.isEmpty else {
      return url.lastPathComponent
    }
    let ending = url.pathExtension
    let hasOne = ending.isEmpty || (suggested as NSString).pathExtension.lowercased() == ending.lowercased()
    return hasOne ? suggested : "\(suggested).\(ending)"
  }

  private static func open(_ files: [URL]) async -> Bool {
    guard !files.isEmpty else { return false }
    // Unite.app/Contents/PlugIns/UniteShare.appex
    let app = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    do {
      _ = try await NSWorkspace.shared.open(files, withApplicationAt: app, configuration: NSWorkspace.OpenConfiguration())
      return true
    } catch {
      log.error("Could not open the app: \((error as NSError).code)")
      return false
    }
  }
}
