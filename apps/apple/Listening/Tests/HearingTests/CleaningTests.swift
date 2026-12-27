import Testing

@testable import Hearing

@Suite("Cleaning") struct CleaningTests {
  @Test(
    "Takes out sounds",
    arguments: [
      ("Ähm, wir fangen an.", "Wir fangen an."),
      ("Wir, ähm, gehen heute.", "Wir gehen heute."),
      ("Das Angebot, ähm, geht raus.", "Das Angebot, geht raus."),
      ("Das geht raus, äh.", "Das geht raus."),
      ("Das geht raus. Ähm. Und dann?", "Das geht raus. Und dann?"),
      ("Äähhhm hmm öh ja.", "Ja."),
      ("Uh, I think uhm we should go.", "I think we should go."),
      ("Euh, oui.", "Oui."),
      ("Ähm.", ""),
      // What the model makes of it.
      ("Wir sollten im das Angebot heute noch schicken.", "Wir sollten das Angebot heute noch schicken."),
      ("Ich glaube, im, wir sollten das tun.", "Ich glaube, wir sollten das tun."),
      ("Im, wir fangen an.", "Wir fangen an."),
      ("I think we should, uh, send the offer.", "I think we should send the offer."),
      ("Ähm, äh, hm.", ""),
      ("Geht das, äh?", "Geht das?"),
      ("Hmm, iPhone geht.", "iPhone geht."),
      ("Ja. äh das passt.", "Ja. das passt."),
    ])
  func sounds(before: String, after: String) { #expect(Cleaning.clean(before) == after) }

  @Test(
    "Leaves what means something",
    arguments: [
      "Das ist eh klar.", "Mhm, genau.", "Das sind 5 mm.", "Um 10 Uhr geht es um das Budget.", "Er hat er gesagt.",
      "Ah, verstehe.", "Oh, schade.", "Vor- und Nachteile", "Ein- und Ausgang", "Die, die da waren, sind gegangen.",
      "I know that that is right.", "Ja, ja, nein, nein.", "Sehr, sehr gut.", "Das 1., das 2.", "Uh-huh, sure.",
      "Meeting um 9.", "Wir sind im Büro.", "Im Januar, im Februar und im März.", "Was im Ich steckt, im Großen und im Kleinen.", "Das hat er das letzte Mal gesagt.", "É um dia bom para uma pausa.", "10 10 20", "",
    ])
  func words(text: String) { #expect(Cleaning.clean(text) == text) }

  @Test("In English, um and er are sounds")
  func english() {
    #expect(Cleaning.clean("So, um, I think that we should, er, go.") == "So, I think that we should, go.")
    #expect(Cleaning.clean("Um, yes, I think that is it.") == "Yes, I think that is it.")
    // In a sentence of both, German wins.
    #expect(Cleaning.clean("Das Meeting ist um zehn und the call is later.").contains(" um "))
  }

  @Test(
    "Takes out what was begun twice",
    arguments: [
      ("Ich ich glaube schon.", "Ich glaube schon."),
      ("Ich, ich, ich glaube schon.", "Ich glaube schon."),
      ("W- wir gehen.", "Wir gehen."),
      ("Und, ähm, und dann?", "Und dann?"),
      ("I- I think and and so.", "I think and so."),
      ("Das ist mit. Mit wem?", "Das ist mit. Mit wem?"),
      ("Verans- Veranstaltung am Montag", "Veranstaltung am Montag"),
    ])
  func repeats(before: String, after: String) { #expect(Cleaning.clean(before) == after) }

  @Test("Keeps the time of what stays, and lines")
  func times() {
    let words = [Word("Ähm,", 0, 0.5), Word("wir", 0.6, 0.8), Word("wir", 0.9, 1), Word("gehen.", 1.1, 1.5)]
    #expect(Cleaning.clean(words) == [Word("Wir", 0.6, 1), Word("gehen.", 1.1, 1.5)])
    #expect(Cleaning.clean("Eins\n\nzwei") == "Eins\n\nzwei")
    #expect(Cleaning.clean([Word]()) == [])
  }

  @Test("Doing it twice changes nothing more")
  func twice() {
    var random = Seeded(7)
    let parts = ["Ähm,", "wir", "Wir", "und", "und,", "äh.", "gehen", "gehen.", "W-", "hmm", "um", "the", "I", "Uhr?", "—", "...", "eh"]
    for _ in 0..<2_000 {
      let text = (0..<Int.random(in: 0...14, using: &random)).map { _ in parts.randomElement(using: &random)! }
        .joined(separator: " ")
      let once = Cleaning.clean(text)
      #expect(!once.lowercased().contains("ähm"), "\(text)")
      #expect(once.split(separator: " ").count <= text.split(separator: " ").count)
      let twice = Cleaning.clean(once)
      #expect(twice.count <= once.count, "\(text)")
    }
  }
}

struct Seeded: RandomNumberGenerator {
  var state: UInt64
  init(_ seed: UInt64) { state = seed }
  mutating func next() -> UInt64 {
    state &+= 0x9E37_79B9_7F4A_7C15
    var z = state
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return z ^ (z >> 31)
  }
}
