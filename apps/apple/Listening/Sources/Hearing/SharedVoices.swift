import Foundation

/// The voices of everybody in the workspace, as the server has them, see `packages/contracts/src/voices.ts`.
public struct SharedVoices: Decodable, Sendable {
  struct Owner: Codable, Hashable, Sendable {
    var kind: Person.Kind
    var id: String
    var person: Person { Person(kind: kind, id: id, name: "") }
  }
  struct Voice: Decodable, Sendable {
    var id: UUID
    var person: Owner
  }
  struct Print: Codable, Equatable, Sendable {
    var source: String
    var values: Data
    var seconds: Double

    init(_ sample: VoiceBook.Sample) {
      source = sample.source
      values = sample.print.values.withUnsafeBytes { Data($0) }
      seconds = sample.print.seconds
    }

    /// `nil` for what makes no sense.
    var voiceprint: Voiceprint? {
      guard values.count % 4 == 0, seconds.isFinite, seconds >= VoiceBook.enough else { return nil }
      let numbers = values.withUnsafeBytes { bytes in
        stride(from: 0, to: bytes.count, by: 4).map { bytes.loadUnaligned(fromByteOffset: $0, as: Float.self) }
      }
      let print = Voiceprint(numbers, seconds: seconds)
      return print.values.isEmpty ? nil : print
    }
  }
  struct Read: Decodable, Sendable {
    var id: UUID
    var print: Print
  }
  var voices: [Voice]
  var refused: [Owner]
  /// Those that were asked for with `need`.
  var prints: [Read]?
  /// New ones from here that the server has not taken, and never will.
  var rejected: [UUID]?
}

/// What the page has to tell the server next. Nothing if both have the same.
public struct VoiceSteps: Encodable, Equatable, Sendable {
  struct Added: Encodable, Equatable, Sendable {
    var id: UUID
    var person: SharedVoices.Owner
    var print: SharedVoices.Print
  }
  static let atOnce = 200
  var need: [UUID] = []
  var forget: [UUID] = []
  var add: [Added] = []
}

extension VoiceBook {
  /// Takes what others have named or deleted, and says what is new here. Asked again until nothing is left to do.
  public mutating func exchange(_ shared: SharedVoices, now: Date = .now) -> VoiceSteps {
    guard isOn else { return VoiceSteps() }
    let isRefused = Set(shared.refused.map(\.person.key))
    refused = isRefused.isEmpty ? nil : isRefused
    remove(isNews: false) { person, _ in isRefused.contains(person.key) }
    let rejected = Set(shared.rejected ?? [])
    remove(isNews: false) { _, sample in sample.isShared != true && sample.id.map(rejected.contains) ?? false }

    let owners = Dictionary(shared.voices.map { ($0.id, $0.person) }, uniquingKeysWith: { first, _ in first })
    let gone = Set(deleted ?? []).intersection(owners.keys)
    deleted = gone.isEmpty ? nil : gone.sorted { $0.uuidString < $1.uuidString }
    // The server had it before: somebody has deleted it for everybody.
    remove(isNews: false) { _, sample in sample.isShared == true && sample.id.map { owners[$0] == nil } ?? true }
    changeSamples { _, sample in
      let id = sample.id ?? UUID()
      sample.id = id
      if owners[id] != nil { sample.isShared = true }
    }

    var here = Set(known.flatMap(\.samples).compactMap(\.id)).union(gone)
    for read in shared.prints ?? [] where !here.contains(read.id) {
      // Also if it cannot be read, or it would be asked for forever.
      here.insert(read.id)
      guard let owner = owners[read.id], let print = read.print.voiceprint else { continue }
      put(Sample(source: read.print.source, print: print, date: now, id: read.id, isShared: true), of: owner.person)
    }

    var steps = VoiceSteps(forget: deleted ?? [])
    steps.need = Array(shared.voices.map(\.id).filter { !here.contains($0) }.prefix(VoiceSteps.atOnce))
    let new = known.filter { $0.person.kind != .name }.flatMap { one in
      one.samples.filter { $0.isShared != true }.compactMap { sample in
        sample.id.map { VoiceSteps.Added(id: $0, person: .init(kind: one.person.kind, id: one.person.id), print: .init(sample)) }
      }
    }
    steps.add = Array(new.prefix(VoiceSteps.atOnce))
    return steps
  }
}
