import Testing

@testable import Hearing

/// "0 Hallo zusammen. | 1 Hallo." with a word every 0.4 seconds.
private func meeting(_ parts: [(voice: Int, text: String)], gap: Double = 0.3) -> (words: [Word], spans: [Span]) {
  var (words, spans): ([Word], [Span]) = ([], [])
  var time = 0.0
  for part in parts {
    let start = time
    for word in part.text.split(separator: " ") {
      words.append(Word(String(word), time, time + 0.35))
      time += 0.4
    }
    spans.append(Span(voice: part.voice, start: start, end: time))
    time += gap
  }
  return (words, spans)
}

private func said(_ lines: [Line]) -> [String] { lines.map { "\($0.voice.number) \($0.text)" } }

@Suite("Turns") struct TurnsTests {
  @Test("A word does not last until the next one, minutes later")
  func trimmed() {
    let words = Turns.trimmed([Word("eins.", 0, 9), Word("zwei", 9, 9.4), Word("1984", 10, 11.9)])
    #expect(words.map(\.start) == [0, 9, 10])
    #expect(abs(words[0].end - 1) < 0.001)
    #expect(words[1].end == 9.4 && words[2].end == 11.9)
  }

  @Test("An answer from the other side comes between question and thanks")
  func answered() {
    let asks = [Word("Passt", 0, 0.4), Word("das?", 0.4, 0.8), Word("Gut.", 2.0, 2.3), Word("Dann", 2.4, 2.6), Word("los.", 2.6, 2.9)]
    let answer = [Word("Ja.", 1.2, 1.5)]
    let spans = [Span(voice: 0, start: 0, end: 3)]
    #expect(Turns.lines(of: asks, spoken: spans, in: .room).count == 1)
    let room = Turns.lines(of: asks, spoken: spans, in: .room, between: answer)
    let all = Turns.merge([room, Turns.lines(of: answer, spoken: spans, in: .others, between: asks)])
    #expect(all.map(\.text) == ["Passt das?", "Ja.", "Gut. Dann los."])
    // Whoever only says yes meanwhile takes nothing apart.
    let meanwhile = [Word("Ja.", 0.5, 0.7)]
    #expect(Turns.lines(of: asks, spoken: spans, in: .room, between: meanwhile).count == 1)
  }

  @Test("One line for each time somebody speaks")
  func simple() {
    let (words, spans) = meeting([(0, "Hallo zusammen."), (1, "Hallo Anna, wie geht es?"), (0, "Gut.")])
    let lines = Turns.lines(of: words, spoken: spans, in: .room)
    #expect(said(lines) == ["0 Hallo zusammen.", "1 Hallo Anna, wie geht es?", "0 Gut."])
    #expect(lines[1].at == spans[1].start)
    #expect(lines[1].voice == VoiceKey(.room, 1))
  }

  @Test("Eight people, in any order", arguments: 1...20)
  func eight(seed: Int) {
    var random = Seeded(UInt64(seed))
    var parts: [(voice: Int, text: String)] = []
    for number in 0..<60 {
      var voice = Int.random(in: 0..<8, using: &random)
      if voice == parts.last?.voice { voice = (voice + 1) % 8 }
      let count = Int.random(in: 2...12, using: &random)
      parts.append((voice, "Satz " + (0..<count).map { "n\(number)w\($0)" }.joined(separator: " ") + "."))
    }
    var (words, spans) = meeting(parts)
    // Neither model is exact.
    for index in spans.indices {
      spans[index].start += Double.random(in: -0.12...0.12, using: &random)
      spans[index].end += Double.random(in: -0.12...0.12, using: &random)
    }
    for index in words.indices {
      let shift = Double.random(in: -0.08...0.08, using: &random)
      words[index].start += shift
      words[index].end += shift
    }
    #expect(said(Turns.lines(of: words, spoken: spans, in: .room)) == parts.map { "\($0.voice) \($0.text)" })
  }

  @Test("The end of a sentence stays with whoever said it")
  func sentences() {
    let (words, spans) = meeting([(0, "Wir machen das am Montag."), (1, "Das passt mir sehr gut.")], gap: 0)
    for shift in [-0.45, -0.3, 0.3, 0.45] {
      let late = [Span(voice: 0, start: 0, end: spans[0].end + shift), Span(voice: 1, start: spans[0].end + shift, end: 9)]
      #expect(
        said(Turns.lines(of: words, spoken: late, in: .room)) == ["0 Wir machen das am Montag.", "1 Das passt mir sehr gut."],
        "\(shift)")
    }
  }

  @Test("Two at once: whoever spoke goes on")
  func overlap() {
    let words = meeting([(0, "Ich erkläre das jetzt ganz in Ruhe.")]).words
    let spans = [Span(voice: 0, start: 0, end: 3), Span(voice: 1, start: 1, end: 2)]
    #expect(said(Turns.lines(of: words, spoken: spans, in: .room)) == ["0 Ich erkläre das jetzt ganz in Ruhe."])
  }

  @Test("Without anybody, there is still a transcript")
  func nobody() {
    let words = [Word("Hallo", 0, 0.4), Word("Welt.", 0.5, 0.9)]
    #expect(said(Turns.lines(of: words, spoken: [], in: .others)) == ["0 Hallo Welt."])
    #expect(Turns.lines(of: [], spoken: [Span(voice: 1, start: 0, end: 1)], in: .room).isEmpty)
    // Too far from anybody: whoever spoke last.
    let far = [Span(voice: 2, start: 0, end: 1)]
    #expect(Turns.speakers(of: [Word("a", 0, 1), Word("b", 50, 51)], spans: far) == [2, 2])
  }

  @Test("A pause and a long talk begin new lines")
  func long() {
    let pause = [Word("Eins.", 0, 0.5), Word("Zwei.", 5, 5.5)]
    #expect(Turns.lines(of: pause, spoken: [Span(voice: 0, start: 0, end: 6)], in: .room).count == 2)
    let sentence = Array(repeating: "wort", count: 9).joined(separator: " ") + "."
    let (words, spans) = meeting([(0, Array(repeating: sentence, count: 40).joined(separator: " "))])
    let lines = Turns.lines(of: words, spoken: spans, in: .room)
    #expect(lines.count > 4)
    #expect(lines.allSatisfy { $0.text.hasSuffix(".") && $0.text.count < 420 })
    // Without a single full stop.
    let (endless, one) = meeting([(0, Array(repeating: "wort", count: 2_000).joined(separator: " "))])
    #expect(Turns.lines(of: endless, spoken: one, in: .room).allSatisfy { $0.text.count <= Turns.most + 20 })
  }

  @Test("Whoever only says äh says nothing")
  func onlySounds() {
    let (words, spans) = meeting([(0, "Also gut."), (1, "Ähm."), (0, "Weiter geht es.")])
    #expect(said(Turns.lines(of: words, spoken: spans, in: .room)) == ["0 Also gut.", "0 Weiter geht es."])
  }

  @Test("Nothing gets lost, whatever the models say", arguments: 1...200)
  func nothingLost(seed: Int) {
    var random = Seeded(UInt64(seed))
    var time = 0.0
    let words = (0..<Int.random(in: 0...80, using: &random)).map { index in
      time += Double.random(in: 0...1.5, using: &random)
      let end = time + Double.random(in: -0.1...0.6, using: &random)
      return Word("w\(index)" + (Bool.random(using: &random) ? "." : ""), time, end)
    }
    let spans = (0..<Int.random(in: 0...30, using: &random)).map { _ in
      let start = Double.random(in: -2...(time + 2), using: &random)
      return Span(voice: Int.random(in: 0..<8, using: &random), start: start, end: start + Double.random(in: 0...20, using: &random))
    }
    let lines = Turns.lines(of: words, spoken: spans, in: .room)
    #expect(lines.map(\.text).joined(separator: " ") == words.map(\.text).joined(separator: " "))
    #expect(lines.allSatisfy { $0.end >= $0.at })
  }

  @Test("Both sides of a call, in order")
  func merged() {
    func line(_ at: Double, _ track: Track) -> Line { Line(at: at, end: at + 1, voice: VoiceKey(track, 0), text: "\(at)") }
    let lines = Turns.merge([[line(0, .room), line(4, .room)], [line(2, .others), line(4, .others)]])
    #expect(lines.map(\.at) == [0, 2, 4, 4])
    #expect(lines[2].voice.track == .room)
  }

  @Test("Three hours are quick")
  func quick() {
    let (words, spans) = meeting((0..<4_000).map { ($0 % 8, "Das ist ein ganz normaler Satz ohne Besonderheiten.") })
    let begin = ContinuousClock.now
    #expect(Turns.lines(of: words, spoken: spans, in: .room).count == 4_000)
    #expect(ContinuousClock.now - begin < .seconds(10))
  }
}

@Suite("Echo") struct EchoTests {
  @Test("What is left of an echo is not a word, but whoever speaks at the same time is heard")
  func rest() {
    // The others speak in the first two seconds. After one of them, somebody in the room does as well.
    let others = (0..<400).map { Float($0 < 200 ? 0.2 : 0) }
    let heard = (0..<400).map { Float($0 < 100 ? 0.1 : $0 < 200 ? 0.15 : 0.1) }
    let clean = (0..<400).map { Float($0 < 100 ? 0.01 : 0.1) }
    let words = [Word("left", 0.2, 0.8), Word("both", 1.2, 1.8), Word("alone", 2.5, 3), Word("beyond", 9, 9.5)]
    let kept = Echo.without(words, heard: heard, clean: clean, others: others)
    #expect(kept.map(\.text) == ["both", "alone", "beyond"])
    // Quiet by itself, not because something was taken out.
    #expect(Echo.without(words, heard: heard, clean: clean, others: others.map { _ in 0 }).count == 4)
    #expect(Echo.without([], heard: [], clean: [], others: []).isEmpty)
  }

  @Test("Of several channels, those that are empty do not make the others quieter")
  func mixing() {
    let voice: [Float] = [0.4, -0.4, 0.2]
    let nothing: [Float] = [0, 0, 0]
    #expect(Mixing.one(of: [voice]) == voice)
    #expect(Mixing.one(of: [voice, nothing, nothing, nothing]) == voice)
    #expect(Mixing.one(of: [voice, voice]) == voice)
    #expect(Mixing.one(of: [nothing, nothing]) == nothing)
    #expect(Mixing.one(of: []).isEmpty)
  }

  private func line(_ at: Double, _ text: String, _ track: Track) -> Line {
    Line(at: at, end: at + Double(text.split(separator: " ").count) * 0.4, voice: VoiceKey(track, 0), text: text)
  }

  @Test("What the others said is not said twice")
  func twice() {
    let others = [line(10, "Wir sollten das Angebot bis Freitag schicken.", .others)]
    let room = [
      line(10.2, "Wir sollten das Angebot bis Freitag schicken.", .room),
      line(10.3, "sollten das Angebot bis Freitag.", .room),
      line(14, "Ja, das machen wir so.", .room),
      line(40, "Wir sollten das Angebot bis Freitag schicken.", .room),
    ]
    #expect(Echo.without(room, echoOf: others).map(\.at) == [14, 40])
  }

  @Test("Short answers at the same time stay")
  func short() {
    #expect(Echo.without([line(1, "Ja, genau.", .room)], echoOf: [line(1, "Ja, genau.", .others)]).count == 1)
    #expect(Echo.without([line(1, "Eins zwei drei", .room)], echoOf: []).count == 1)
  }

  private func speech(_ seconds: Int, seed: UInt64) -> [Float] {
    var random = Seeded(seed)
    var values: [Float] = []
    while values.count < seconds * 100 {
      let loud = Float.random(in: 0.02...0.2, using: &random)
      values += (0..<Int.random(in: 8...30, using: &random)).map { _ in loud * Float.random(in: 0.7...1.3, using: &random) }
      values += Array(repeating: 0.0005, count: Int.random(in: 3...40, using: &random))
    }
    return Array(values.prefix(seconds * 100))
  }

  @Test("Hears a loudspeaker in the room, but not headphones", arguments: 1...20)
  func loudspeaker(seed: Int) {
    let others = speech(60, seed: UInt64(seed))
    let me = speech(60, seed: UInt64(seed + 1_000))
    var random = Seeded(UInt64(seed))
    let noise = others.map { _ in Float.random(in: 0.001...0.003, using: &random) }
    for delay in [0, 3, 12, 30] {
      let echo = Array(repeating: 0, count: delay) + others.dropLast(delay).map { $0 * 0.3 }
      #expect(Echo.isAudible(room: zip(noise, echo).map(+), others: others), "\(delay)")
    }
    #expect(!Echo.isAudible(room: zip(noise, me).map(+), others: others))
    #expect(!Echo.isAudible(room: noise, others: others))
    #expect(!Echo.isAudible(room: me, others: others.map { _ in 0 }))
    #expect(!Echo.isAudible(room: [], others: []))
  }

  @Test("Loudness")
  func loudness() {
    let values = Echo.loudness(of: Array(repeating: 0.5, count: 16_000 + 7))
    #expect(values.count == 101)
    #expect(values.allSatisfy { abs($0 - 0.5) < 0.001 })
    #expect(Echo.loudness(of: []).isEmpty)
  }
}
