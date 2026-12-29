import Foundation
import Testing

@testable import Hearing

private let anna = Person(kind: .member, id: "a", name: "Anna")
private let ben = Person(kind: .contact, id: "b", name: "Ben")
private let guest = Person(kind: .name, name: "Herr Muster")

/// A voice, as different from the others as real ones are, and a bit different every time.
private func print(_ number: Int, day: UInt64 = 0, apart: Float = 0.35, seconds: Double = 20) -> Voiceprint {
  var person = Seeded(UInt64(number) &* 7_919 &+ 1)
  var today = Seeded(UInt64(number) &* 104_729 &+ day &* 31 &+ 5)
  return Voiceprint(
    (0..<256).map { _ in
      Float.random(in: -1...1, using: &person) + apart * (day == 0 ? 0 : Float.random(in: -1...1, using: &today)) * 1.5
    }, seconds: seconds)
}

private func taught(_ people: [(Person, Int)]) -> VoiceBook {
  var book = VoiceBook()
  for (index, (person, voice)) in people.enumerated() {
    book.keep([("Person \(index)", print(voice))], of: "m0")
    do { let got = book.learn("Person \(index)", of: "m0", is: person); #expect(got) }
  }
  return book
}

@Suite("Voices") struct VoicesTests {
  let key = VoiceKey(.room, 0)

  @Test("Recognizes somebody again, and nobody else", arguments: 1...30)
  func again(day: Int) {
    let book = taught([(anna, 1), (ben, 2), (guest, 3)])
    let voices = [0: 1, 1: 2, 2: 3, 3: 4].reduce(into: [VoiceKey: Voiceprint]()) {
      $0[VoiceKey(.room, $1.key)] = print($1.value, day: UInt64(day))
    }
    let found = book.recognize(voices)
    #expect(found == [VoiceKey(.room, 0): anna, VoiceKey(.room, 1): ben, VoiceKey(.room, 2): guest])
  }

  @Test("Eight known people in one room")
  func eight() {
    let people = (0..<8).map { (Person(kind: .contact, id: "\($0)", name: "\($0)"), $0 + 10) }
    let book = taught(people)
    let voices = Dictionary(uniqueKeysWithValues: people.enumerated().map { (VoiceKey(.others, $0), print($1.1, day: 3)) })
    let found = book.recognize(voices)
    for (index, person) in people.enumerated() { #expect(found[VoiceKey(.others, index)] == person.0) }
  }

  @Test("A second is not enough")
  func short() {
    let book = taught([(anna, 1)])
    #expect(book.recognize([key: print(1, day: 1, seconds: 1)]).isEmpty)
    var other = VoiceBook()
    other.keep([("Person 1", print(1, seconds: 1))], of: "m")
    do { let got = other.learn("Person 1", of: "m", is: anna); #expect(!got) }
  }

  @Test("Whoever is in the meeting may sound different")
  func attendees() {
    let book = taught([(anna, 1), (ben, 2)])
    let hoarse = print(1, day: 9, apart: 1.0)
    let likeness = print(1).likeness(to: hoarse)
    #expect((0.45..<0.6).contains(likeness), "\(likeness)")
    #expect(book.recognize([key: hoarse]).isEmpty)
    #expect(book.recognize([key: hoarse], attendees: [anna]) == [key: anna])
    #expect(book.recognize([key: hoarse], attendees: [ben]).isEmpty)
  }

  @Test("Two who sound alike: rather nobody")
  func twins() {
    let twin = Voiceprint(zip(print(1).values, print(50).values).map { $0 + 0.05 * $1 }, seconds: 20)
    var book = taught([(anna, 1)])
    book.keep([("Person 1", twin)], of: "m1")
    book.learn("Person 1", of: "m1", is: ben)
    #expect(book.recognize([key: print(1, day: 2)]).isEmpty)
  }

  @Test("Once somebody has a name, their other voices in the meeting have it too")
  func matches() {
    var book = VoiceBook()
    book.keep([("Person 1", print(1)), ("Person 2", print(2)), ("Person 3", print(1, day: 2)), ("Person 4", print(1, seconds: 1))], of: "m")
    book.keep([("Person 1", print(1, day: 3))], of: "other")
    #expect(book.matches(in: "m").isEmpty)
    book.learn("Person 1", of: "m", is: anna)
    #expect(Set(book.matches(in: "m").map(\.label)) == ["Person 1", "Person 3"])
    #expect(book.matches(in: "m").allSatisfy { $0.person == anna })
    book.turn(on: false, in: "m")
    #expect(book.matches(in: "m").isEmpty)
  }

  @Test("One person who was taken for two is both")
  func split() {
    let book = taught([(anna, 1)])
    let second = VoiceKey(.room, 1)
    #expect(book.recognize([key: print(1, day: 1), second: print(1, day: 2)]) == [key: anna, second: anna])
    // Not if the second one is only similar.
    let similar = print(1, day: 9, apart: 0.8)
    #expect(book.recognize([key: print(1, day: 1), second: similar], attendees: [anna]).count == 1)
    // Heard in the room and through the computer, for example with a phone in the same room.
    #expect(book.recognize([key: print(1, day: 1), VoiceKey(.others, 0): print(1, day: 2)]).count == 2)
  }

  @Test("A correction takes the voice away from whoever had it")
  func correction() {
    var book = VoiceBook()
    book.keep([("Person 1", print(1))], of: "m")
    book.learn("Person 1", of: "m", is: ben)
    #expect(book.recognize([key: print(1, day: 1)]) == [key: ben])
    book.learn("Person 1", of: "m", is: anna)
    #expect(book.recognize([key: print(1, day: 1)]) == [key: anna])
    #expect(book.known.map(\.person) == [anna])
    book.unlearn("Person 1", of: "m")
    #expect(book.known.isEmpty)
  }

  @Test("Follows new names in the transcript")
  func rename() {
    var book = VoiceBook()
    book.keep([("Person 1", print(1)), ("Person 2", print(2, seconds: 5))], of: "m")
    book.learn("Person 1", of: "m", is: anna)
    book.rename("Person 1", to: "Anna", of: "m")
    do { let got = book.learn("Person 1", of: "m", is: ben); #expect(!got) }
    do { let got = book.learn("Anna", of: "m", is: ben); #expect(got) }
    #expect(book.known.map(\.person) == [ben])
    // Both were the same.
    book.rename("Person 2", to: "Anna", of: "m")
    #expect(book.heard.map(\.label) == ["Anna"])
    #expect(book.heard[0].print.seconds == 20)
    book.keep([("Person 3", print(3, seconds: 50))], of: "m")
    book.rename("Person 3", to: "Anna", of: "m")
    #expect(book.heard.map(\.print.seconds) == [50])
    book.rename("Nobody", to: "Anna", of: "m")
    book.rename("Anna", to: "Anna", of: "m")
    #expect(book.heard.count == 1)
  }

  @Test("Forgets what it has to")
  func forget() {
    var book = taught([(anna, 1), (ben, 2)])
    book.forget(meeting: "m0")
    #expect(book.heard.isEmpty)
    #expect(book.known.count == 2)
    book.forget(Person(kind: .member, id: "a", name: "Another name by now"))
    #expect(book.known.map(\.person) == [ben])
    book.forgetAll()
    #expect(book == VoiceBook())
    let old = Date(timeIntervalSinceNow: -91 * 24 * 3600)
    book.keep([("Person 1", print(1))], of: "old", now: old)
    book.keep([("Person 1", print(1))], of: "new")
    #expect(book.heard.map(\.meeting) == ["new"])
  }

  @Test("Does not grow without end")
  func grows() {
    var book = VoiceBook()
    for number in 0..<40 {
      book.keep([("Person 1", print(1, day: UInt64(number), seconds: Double(number + 5)))], of: "m\(number)")
      book.learn("Person 1", of: "m\(number)", is: anna)
    }
    #expect(book.known[0].samples.count == VoiceBook.mostSamples)
    #expect(book.known[0].samples.last?.source == "m39/Person 1")
  }

  @Test("Broken numbers are nobody")
  func broken() {
    let book = taught([(anna, 1)])
    for values in [[], [Float](repeating: 0, count: 256), [Float](repeating: .nan, count: 256), [1, 2, 3]] {
      #expect(book.recognize([key: Voiceprint(values, seconds: 10)]).isEmpty)
    }
    #expect(Voiceprint.average([]) == nil)
    #expect(Voiceprint.average([Voiceprint([1, 0], seconds: 3), Voiceprint([0, 1], seconds: 1)])?.seconds == 4)
  }

  @Test("Knows the voices of the same meeting when it goes on hours later, also without a name")
  func goesOn() {
    var book = VoiceBook()
    book.keep([("Person 1", print(1)), ("Person 2", print(2)), ("Anna", print(3))], of: "m")
    let later = [VoiceKey(.room, 0): print(2, day: 1), VoiceKey(.room, 1): print(3, day: 1), VoiceKey(.others, 0): print(4, day: 1)]
    do { let got = book.again(later, of: "m"); #expect(got == [VoiceKey(.room, 0): "Person 2", VoiceKey(.room, 1): "Anna"]) }
    do { let got = book.again(later, of: "other"); #expect(got.isEmpty) }
    book.keep([("Person 2", print(2, day: 1))], of: "m")
    #expect(book.heard.count == 3)
    #expect(book.heard.first { $0.label == "Person 2" }?.print.seconds == 40)
    book.learn("Person 2", of: "m", is: Person(kind: .name, name: "Ben"))
    do { let got = book.again([VoiceKey(.room, 0): print(2, day: 2)], of: "m"); #expect(got == [VoiceKey(.room, 0): "Person 2"]) }
    book.forget(meeting: "m")
    do { let got = book.again(later, of: "m"); #expect(got.isEmpty) }
  }

  @Test("People") func people() {
    #expect(Person(kind: .name, id: "x", name: " Eva ") == Person(kind: .name, name: "eva"))
    #expect(Person(kind: .member, id: "1", name: "Eva") != Person(kind: .contact, id: "1", name: "Eva"))
  }

  @Test("On the device, one file for each account") @MainActor
  func store() throws {
    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: folder) }
    let store = VoiceStore(folder: folder)
    #expect(store.book(of: "one") == VoiceBook())
    try store.change("one") { $0 = taught([(anna, 1)]) }
    try store.change("../two") { $0 = taught([(ben, 1)]) }
    let again = VoiceStore(folder: folder)
    #expect(again.book(of: "one").known.map(\.person) == [anna])
    #expect(again.book(of: "../two").known.map(\.person) == [ben])
    #expect(try FileManager.default.contentsOfDirectory(atPath: folder.path).count == 2)
    again.remove("one")
    #expect(VoiceStore(folder: folder).book(of: "one") == VoiceBook())
    #expect(again.book(of: "one") == VoiceBook())
    try Data("broken".utf8).write(to: folder.appending(path: "three.json"))
    #expect(again.book(of: "three") == VoiceBook())
  }
}
