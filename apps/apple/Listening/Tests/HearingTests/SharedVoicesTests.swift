import Foundation
import Testing

@testable import Hearing

private let mira = Person(kind: .contact, id: "c1", name: "Mira")
private let ben = Person(kind: .member, id: "m1", name: "Ben")

private func print(_ number: Int, day: UInt64 = 0) -> Voiceprint {
  var person = Seeded(UInt64(number) &* 7_919 &+ 1)
  var today = Seeded(UInt64(number) &* 104_729 &+ day &* 31 &+ 5)
  return Voiceprint(
    (0..<256).map { _ in Float.random(in: -1...1, using: &person) + 0.4 * Float.random(in: -1...1, using: &today) }, seconds: 20)
}

/// Does what `voices.service.ts` does, and what the page does with it.
private struct Server {
  var voices: [UUID: (person: SharedVoices.Owner, print: SharedVoices.Print)] = [:]
  var refused: [SharedVoices.Owner] = []
  /// Deleted for good, or no longer a member.
  var gone: Set<String> = []

  mutating func sync(_ book: inout VoiceBook) {
    var need: [UUID] = []
    var rejected: [UUID] = []
    for _ in 0..<20 {
      let steps = book.exchange(
        SharedVoices(
          voices: voices.map { .init(id: $0, person: $1.person) }, refused: refused,
          prints: need.compactMap { id in voices[id].map { .init(id: id, print: $0.print) } }, rejected: rejected))
      need = steps.need
      for id in steps.forget { voices[id] = nil }
      rejected = steps.add.filter { refused.contains($0.person) || gone.contains($0.person.id) }.map(\.id)
      for voice in steps.add where !rejected.contains(voice.id) { voices[voice.id] = (voice.person, voice.print) }
      if steps == VoiceSteps() { return }
    }
    Issue.record("Never comes to an end")
  }
}

private func learn(_ book: inout VoiceBook, _ voice: Int, as person: Person, in meeting: String) {
  book.keep([("Person 1", print(voice))], of: meeting)
  let isKnown = book.learn("Person 1", of: meeting, is: person)
  #expect(isKnown)
}
private func whoIs(_ voice: Int, _ book: VoiceBook) -> Person? {
  book.recognize([VoiceKey(.room, 0): print(voice, day: 3)]).values.first
}

@Suite("Voices of everybody") struct SharedVoicesTests {
  private var server = Server()
  private var one = VoiceBook()
  private var two = VoiceBook()

  init() {
    learn(&one, 1, as: mira, in: "m1")
    learn(&two, 2, as: ben, in: "m2")
    server.sync(&one)
    server.sync(&two)
    server.sync(&one)
  }

  @Test("Whoever one of them has named is recognized by all") func share() throws {
    #expect(whoIs(1, two) == mira && whoIs(2, two) == ben)
    #expect(whoIs(1, one) == mira && whoIs(2, one) == ben)
    let saved = try JSONDecoder().decode(VoiceBook.self, from: JSONEncoder().encode(two))
    #expect(saved == two)
  }

  @Test("More than fit into one answer") mutating func many() {
    for number in 0..<450 {
      server.voices[UUID()] = (.init(kind: .contact, id: "x\(number)"), .init(.init(source: "s\(number)", print: print(9), date: .now)))
    }
    server.sync(&one)
    #expect(one.known.count == 452)
  }

  @Test("Voices from before they were shared go along, but not those that are only a name") func old() throws {
    var book = VoiceBook()
    learn(&book, 1, as: mira, in: "m1")
    learn(&book, 3, as: Person(kind: .name, name: "Lea"), in: "m3")
    book.changeSamples { _, sample in sample.id = nil }
    var server = Server()
    server.sync(&book)
    #expect(server.voices.values.map(\.person.id) == ["c1"])
    #expect(book.known.count == 2)
  }

  @Test("Deleting and correcting, for everybody") mutating func corrected() {
    // Somebody else has recorded that meeting.
    let isCorrected = two.learn("Person 1", of: "m1", is: ben)
    #expect(isCorrected)
    server.sync(&two)
    server.sync(&one)
    #expect(whoIs(1, one) == ben)
    #expect(!one.known.contains { $0.person == mira })
    one.forget(ben)
    server.sync(&one)
    server.sync(&two)
    #expect(server.voices.isEmpty && two.known.isEmpty)
  }

  @Test("Whoever does not want it is not recognized, and not learned again") mutating func refused() {
    server.refused = [.init(kind: .contact, id: mira.id)]
    server.voices = server.voices.filter { $0.value.person.id != mira.id }
    server.sync(&one)
    server.sync(&two)
    #expect(whoIs(1, one) == nil && whoIs(1, two) == nil)
    one.keep([("Person 1", print(1))], of: "m9")
    let isKnown = one.learn("Person 1", of: "m9", is: mira)
    #expect(!isKnown)
    server.sync(&one)
    #expect(server.voices.count == 1)
  }

  @Test("What the server does not take goes from the device, and nothing else does") mutating func rejected() {
    server.gone = [mira.id]
    learn(&two, 3, as: mira, in: "m5")
    learn(&two, 4, as: Person(kind: .contact, id: "c4", name: "Lea"), in: "m6")
    server.sync(&two)
    // The one that is there already was deleted by nobody.
    #expect(two.known.first { $0.person == mira }?.samples.count == 1)
    #expect(server.voices.count == 3 && two.known.count == 3)
  }

  @Test("Understands the server, whose ids are in small letters") mutating func letters() throws {
    learn(&one, 5, as: Person(kind: .contact, id: "c5", name: "Kim"), in: "m7")
    let empty = SharedVoices(voices: server.voices.map { .init(id: $0, person: $1.person) }, refused: [])
    let added = try #require(one.exchange(empty).add.first)
    let id = added.id.uuidString.lowercased()
    let all = (server.voices.map { ($0.key.uuidString.lowercased(), $0.value.person.id) } + [(id, "c5")])
      .map { #"{"id":"\#($0)","person":{"kind":"contact","id":"\#($1)"}}"# }.joined(separator: ",")
    let answer = Data(#"{"voices":[\#(all)],"refused":[],"prints":[],"rejected":[]}"#.utf8)
    let steps = one.exchange(try JSONDecoder().decode(SharedVoices.self, from: answer))
    #expect(steps == VoiceSteps() && one.known.count == 3)
  }

  @Test("Turned off, nothing is left here, and the others keep theirs") mutating func off() {
    two.turn(on: false)
    server.sync(&two)
    #expect(two.known.isEmpty && server.voices.count == 2)
    two.turn(on: true)
    server.sync(&two)
    #expect(two.known.count == 2)
  }

  @Test("What makes no sense is not taken") mutating func nonsense() {
    let odd = SharedVoices.Print(.init(source: "s", print: Voiceprint([.nan, 1], seconds: 20), date: .now))
    server.voices[UUID()] = (.init(kind: .contact, id: "odd"), odd)
    let id = UUID()
    let steps = one.exchange(
      SharedVoices(
        voices: server.voices.map { .init(id: $0, person: $1.person) } + [.init(id: id, person: .init(kind: .contact, id: "odd"))],
        refused: [], prints: server.voices.map { .init(id: $0, print: $1.print) } + [.init(id: id, print: odd)]))
    #expect(steps == VoiceSteps())
    #expect(one.known.count == 2)
  }
}
