import Foundation

/// Brings together what was said and who spoke when: two models that know nothing of each other.
public enum Turns {
  /// Longer than that, a pause begins something new.
  static let pause = 2.0
  /// Nobody answers within less.
  static let shortPause = 0.4
  /// From here on, a line ends with the next sentence, so that a time in the transcript leads close to the place.
  static let enough = 320
  static let most = 900

  /// The model lets the last word before a silence go on until the next one, and then nobody seems to have made a pause.
  public static func trimmed(_ words: [Word]) -> [Word] {
    words.map { word in
      // A number is written with few signs and spoken with many.
      let length = word.text.reduce(0.5) { $0 + ($1.isNumber ? 0.4 : 0.1) }
      return Word(word.text, word.start, min(word.end, word.start + length))
    }
  }

  /// - Parameter others: what was said on the other side of an online meeting. An answer from there comes between two sentences,
  /// also if the pause for it was short.
  public static func lines(of words: [Word], spoken spans: [Span], in track: Track, between others: [Word] = []) -> [Line] {
    let answers = others.map { ($0.start + $0.end) / 2 }.sorted()
    var next = 0
    func isAnswered(from: Double, to: Double) -> Bool {
      while next < answers.count, answers[next] < from { next += 1 }
      return next < answers.count && answers[next] < to
    }
    let voices = smoothed(speakers(of: words, spans: spans), words)
    var lines: [Line] = []
    var group: [Word] = []
    var voice = 0

    func finish() {
      let cleaned = Cleaning.clean(group)
      if let first = cleaned.first, let last = cleaned.last {
        lines.append(
          Line(
            at: first.start, end: max(first.start, last.end), voice: VoiceKey(track, voice),
            text: cleaned.map(\.text).joined(separator: " ")))
      }
      group = []
    }

    var length = 0
    for (word, speaker) in zip(words, voices) {
      if let last = group.last {
        let isLong = length > most || (length > enough && last.endsSentence)
        let isAnswered = word.start - last.end > shortPause && isAnswered(from: last.end, to: word.start)
        if speaker != voice || word.start - last.end > pause || isAnswered || isLong {
          finish()
          length = 0
        }
      }
      voice = speaker
      group.append(word)
      length += word.text.count + 1
    }
    finish()
    return lines
  }

  /// Of several who speak at once, whoever does so for most of the word. If nobody seems to, whoever is closest.
  static func speakers(of words: [Word], spans: [Span]) -> [Int] {
    let spans = spans.sorted { $0.start < $1.start }
    let longest = spans.map(\.length).max() ?? 0
    var from = 0
    var last = spans.first?.voice ?? 0
    return words.map { word in
      // No span that ends later begins before this one.
      while from < spans.count, spans[from].start + longest < word.start - 1 { from += 1 }
      var shares: [Int: Double] = [:]
      var closest: (voice: Int, distance: Double)?
      for span in spans[from...] {
        if span.start > word.end + 1 { break }
        // What is very short still has a middle.
        let share = min(span.end, max(word.end, word.start + 0.05)) - max(span.start, word.start)
        if share > 0 { shares[span.voice, default: 0] += share }
        let distance = max(span.start - word.end, word.start - span.end)
        if distance < closest?.distance ?? 1 { closest = (span.voice, distance) }
      }
      // Whoever spoke already goes on, unless somebody else is clearly there.
      if let most = shares.max(by: { ($0.value, $1.key) < ($1.value, $0.key) }) {
        if shares[last, default: 0] < most.value * 0.9 { last = most.key }
      } else if let closest {
        last = closest.voice
      }
      return last
    }
  }

  /// The two models differ by a fraction of a second, so that the last word of a sentence can end up with whoever speaks next.
  static func smoothed(_ voices: [Int], _ words: [Word]) -> [Int] {
    var voices = voices
    guard voices.count > 2 else { return voices }
    for index in 1..<voices.count where voices[index] != voices[index - 1] {
      let (before, after) = (voices[index - 1], voices[index])
      if words[index - 1].endsSentence { continue }
      // The first words still belong to the sentence before.
      if let end = (index..<min(index + 2, words.count)).first(where: { words[$0].endsSentence }),
        words[end].end - words[index].start < 0.7, end + 1 < words.count, voices[index...end].allSatisfy({ $0 == after }),
        voices[end + 1] == after, words[index].start - words[index - 1].end < 0.35
      {
        for place in index...end { voices[place] = before }
        continue
      }
      // The last words already belong to the next one.
      if let end = (max(0, index - 3)..<index - 1).last(where: { words[$0].endsSentence }),
        words[index - 1].end - words[end + 1].start < 0.7, voices[end...index - 1].allSatisfy({ $0 == before }),
        words[index].start - words[index - 1].end < 0.35
      {
        for place in end + 1..<index { voices[place] = after }
      }
    }
    // One word in the middle of a sentence of somebody else.
    for index in 1..<voices.count - 1
    where voices[index - 1] == voices[index + 1] && voices[index] != voices[index - 1] {
      if words[index].end - words[index].start < 0.4, !words[index - 1].endsSentence, !words[index].endsSentence {
        voices[index] = voices[index - 1]
      }
    }
    return voices
  }

  /// Both sides of an online meeting in the order they spoke.
  public static func merge(_ tracks: [[Line]]) -> [Line] {
    tracks.joined().enumerated().sorted { ($0.element.at, $0.offset) < ($1.element.at, $1.offset) }.map(\.element)
  }
}
