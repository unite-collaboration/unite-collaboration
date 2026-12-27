import Foundation
import Testing

@testable import Hearing

@Suite("Speaking") struct SpeakingTests {
  /// How sure the model is, for two voices, from "aaa...bbb".
  private func likely(_ text: String) -> [Float] {
    text.flatMap { letter -> [Float] in
      let row: [Float] =
        switch letter {
        case "a": [0.9, 0.1]
        case "b": [0.1, 0.9]
        case "2": [0.8, 0.8]
        case "?": [0.45, 0.1]
        case "x": [.nan, .nan]
        default: [0.1, 0.1]
        }
      return Array(repeating: row, count: 10).flatMap { $0 }
    }
  }

  private func spans(_ text: String, by size: Int = .max) -> [String] {
    var speaking = Speaking(voices: 2)
    var rest = likely(text)[...]
    while !rest.isEmpty {
      speaking.add(Array(rest.prefix(min(rest.count, size) / 2 * 2)))
      rest = rest.dropFirst(min(rest.count, size) / 2 * 2)
    }
    return speaking.spans().map { "\($0.voice):\(Int(($0.start * 10).rounded()))-\(Int(($0.end * 10).rounded()))" }
  }

  @Test("Who speaks when") func simple() {
    #expect(spans("..aaaa...bbb") == ["0:2-6", "1:9-12"])
    #expect(spans("aa22bb") == ["0:0-4", "1:2-6"])
    #expect(spans("aa??aa") == ["0:0-6"])
    #expect(spans("..??..") == [])
    #expect(spans("aa..aa") == ["0:0-6"])
    #expect(spans("aa...aa") == ["0:0-2", "0:5-7"])
    #expect(spans("a....bb") == ["1:5-7"])
    #expect(spans("aaaxaa") == ["0:0-6"])
    #expect(spans("") == [])
    #expect(spans("..aaaa...bbb2a", by: 14) == spans("..aaaa...bbb2a"))
  }

  @Test("Only where nobody else speaks") func alone() {
    let spans = [
      Span(voice: 0, start: 0, end: 10), Span(voice: 1, start: 4, end: 5), Span(voice: 0, start: 20, end: 21), Span(voice: 2, start: 9, end: 30),
    ]
    let found = Speaking.alone(spans, voice: 0)
    #expect(found.count == 2)
    #expect(abs(found[0].lowerBound - 5.1) < 0.001 || abs(found[0].lowerBound - 0.1) < 0.001)
    #expect(found.allSatisfy { !$0.overlaps(4..<5) && $0.upperBound < 9 })
    #expect(Speaking.alone(spans, voice: 1).isEmpty)
    #expect(Speaking.alone(spans, voice: 7).isEmpty)
    let hour = [Span(voice: 0, start: 0, end: 3_600)]
    #expect(Speaking.alone(hour, voice: 0).count == 1)
    let many = (0..<100).map { Span(voice: 0, start: Double($0) * 10, end: Double($0) * 10 + 5) }
    #expect((60...66).contains(Speaking.alone(many, voice: 0).reduce(0) { $0 + $1.upperBound - $1.lowerBound }))
  }

  @Test("One person taken for two") func same() {
    let a = Voiceprint([1, 0, 0.1], seconds: 10)
    let again = Voiceprint([1, 0.1, 0], seconds: 10)
    let b = Voiceprint([0, 1, 0], seconds: 10)
    let short = Voiceprint([1, 0, 0.1], seconds: 1)
    #expect(Speaking.same([0: a, 1: b, 2: again, 3: short]) == [0: 0, 1: 1, 2: 0, 3: 3])
    #expect(Speaking.same([:]).isEmpty)
  }

  @Test("Reads in pieces what was written") func pieces() throws {
    let url = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).wav")
    defer { try? FileManager.default.removeItem(at: url) }
    let file = try SoundFile(url)
    try file.write((0..<1_000).map { Float($0) / 2_000 })
    try file.close()
    let reader = try SoundReader(url)
    #expect(reader.pieces(of: 300).map(\.count) == [300, 300, 300, 100])
    #expect(reader.pieces(of: 300).flatMap { $0 } == reader.read(0..<1_000))
    let beyond = reader.read(990..<1_010)
    #expect(beyond.count == 20 && beyond.suffix(10).allSatisfy { $0 == 0 })
    #expect(reader.read(-5..<2).prefix(5).allSatisfy { $0 == 0 })
    #expect(reader.read(5_000..<5_002) == [0, 0])
  }
}
