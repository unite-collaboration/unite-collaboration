import Foundation

/// The voices each account knows. They are only in this folder, on this device.
@MainActor public final class VoiceStore {
  private let folder: URL
  private var books: [String: VoiceBook] = [:]

  public init(folder: URL) {
    self.folder = folder
    // Voices from before this was done. Without any, there is no folder yet.
    folder.keepOutOfBackups()
  }

  private func file(_ account: String) -> URL {
    // An account is known by a random id, but a name from elsewhere must never lead out of the folder.
    let name = String(account.map { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") ? $0 : "_" })
    return folder.appending(path: "\(name).json")
  }

  public func book(of account: String) -> VoiceBook {
    if let book = books[account] { return book }
    let book = (try? Data(contentsOf: file(account))).flatMap { try? JSONDecoder().decode(VoiceBook.self, from: $0) }
    books[account] = book ?? VoiceBook()
    return books[account]!
  }

  @discardableResult
  public func change<T>(_ account: String, _ change: (inout VoiceBook) -> T) throws -> T {
    var book = book(of: account)
    let result = change(&book)
    guard book != books[account] else { return result }
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    folder.keepOutOfBackups()
    var options: Data.WritingOptions = .atomic
    #if !os(Linux)
      options.insert(.completeFileProtectionUntilFirstUserAuthentication)
    #endif
    try JSONEncoder().encode(book).write(to: file(account), options: options)
    books[account] = book
    return result
  }

  public func remove(_ account: String) {
    books[account] = nil
    try? FileManager.default.removeItem(at: file(account))
  }
}
