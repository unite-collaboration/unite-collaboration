import Foundation
import Testing

@testable import Unite

@MainActor @Suite struct FilesTests {
  private func file(_ name: String, _ content: Data) throws -> URL {
    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = folder.appending(path: name)
    try content.write(to: file)
    return file
  }

  @Test func givesAFileInPiecesAndOnlyOnce() async throws {
    let content = Data((0..<(Files.pieceSize + 10)).map { UInt8(truncatingIfNeeded: $0) })
    let files = Files()
    #expect(await files.add(try file("Bill 1.pdf", content)))
    let taken = files.take()
    #expect(taken.count == 1)
    #expect(taken.first?["name"] == "Bill 1.pdf")
    #expect(taken.first?["type"] == "application/pdf")
    #expect(files.take().isEmpty)
    let id = try #require(taken.first?["id"].flatMap(UUID.init))
    var read = Data()
    while let piece = await files.read(id, from: UInt64(read.count)), !piece.isEmpty { read += piece }
    #expect(read == content)
    files.finish(id)
    #expect(await files.read(id, from: 0) == nil)
  }

  @Test func refusesFoldersAndWhatIsNotThere() async throws {
    let files = Files()
    let inside = try file("a.txt", Data("a".utf8))
    #expect(await !files.add(inside.deletingLastPathComponent()))
    #expect(await !files.add(inside.appending(path: "nothing")))
    #expect(files.take().isEmpty)
    #expect(await files.read(UUID(), from: 0) == nil)
  }

  @Test func forgetsWithTheAccount() async throws {
    let files = Files()
    #expect(await files.add(try file("a.txt", Data("a".utf8))))
    let id = try #require(files.take().first?["id"].flatMap(UUID.init))
    files.forget()
    #expect(await files.read(id, from: 0) == nil)
  }
}
