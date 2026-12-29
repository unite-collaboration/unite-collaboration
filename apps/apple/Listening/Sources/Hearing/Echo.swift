import Foundation

/// In an online meeting without headphones, the microphone hears the others as well, and they would be in the transcript twice.
public enum Echo {
  /// How loud it is, a hundred times a second.
  public static func loudness(of samples: [Float], rate: Int = 16_000) -> [Float] {
    let step = rate / 100
    return stride(from: 0, to: samples.count, by: step).map { start in
      let part = samples[start..<min(start + step, samples.count)]
      return (part.reduce(0) { $0 + $1 * $1 } / Float(part.count)).squareRoot()
    }
  }

  /// Whether what the computer plays can be heard in the room: then it gets loud in both at the same moments, a little later in
  /// the microphone. Only looks at where the others speak, or silence would look alike everywhere.
  public static func isAudible(room: [Float], others: [Float]) -> Bool {
    let count = min(room.count, others.count)
    guard count > 200 else { return false }
    // In pieces of ten seconds: somebody can put on headphones meanwhile.
    let piece = 1_000
    let latest = 40
    var (heard, looked) = (0, 0)
    for start in stride(from: 0, to: count, by: piece) {
      let end = min(start + piece, count - latest)
      guard end - start > 150 else { break }
      let played = others[start..<end]
      guard played.count(where: { $0 > 0.003 }) > 60, played.contains(where: { $0 < 0.003 }) || spread(played) > 0.2
      else { continue }
      looked += 1
      let best = stride(from: 0, through: latest, by: 2).map { likeness(played, room[start + $0..<end + $0]) }.max() ?? 0
      if best > 0.6 { heard += 1 }
    }
    // Once in a while, two people happen to speak in the same rhythm.
    return looked > 0 && Double(heard) >= max(1, Double(looked) * 0.1)
  }

  private static func spread(_ values: ArraySlice<Float>) -> Float {
    let mean = values.reduce(0, +) / Float(values.count)
    guard mean > 0 else { return 0 }
    return (values.reduce(0) { $0 + ($1 - mean) * ($1 - mean) } / Float(values.count)).squareRoot() / mean
  }

  private static func likeness(_ a: ArraySlice<Float>, _ b: ArraySlice<Float>) -> Float {
    let (meanA, meanB) = (a.reduce(0, +) / Float(a.count), b.reduce(0, +) / Float(b.count))
    var (both, squareA, squareB): (Float, Float, Float) = (0, 0, 0)
    for (x, y) in zip(a, b) {
      both += (x - meanA) * (y - meanB)
      squareA += (x - meanA) * (x - meanA)
      squareB += (y - meanB) * (y - meanB)
    }
    let size = (squareA * squareB).squareRoot()
    return size > 1e-12 ? both / size : 0
  }

  /// Less than that is left of an echo once it is taken out. Whoever speaks at the same time leaves more.
  static let rest: Float = 0.25

  /// Words that were understood out of what is left of an echo: the others spoke at that moment, and taking them out took nearly
  /// everything. All three are as loud as `loudness` says.
  public static func without(_ words: [Word], heard: [Float], clean: [Float], others: [Float]) -> [Word] {
    let count = min(heard.count, clean.count, others.count)
    return words.filter { word in
      let from = max(0, Int(word.start * 100))
      let range = from..<max(from, min(count, Int(max(word.end, word.start + 0.05) * 100)))
      guard !range.isEmpty else { return true }
      // It comes back from the walls for a while.
      let played = range.count { index in others[max(0, index - 25)...index].contains { $0 > 0.003 } }
      guard played * 2 > range.count else { return true }
      func power(_ values: [Float]) -> Float { values[range].reduce(0) { $0 + $1 * $1 } }
      return power(clean) > power(heard) * rest * rest
    }
  }

  /// The same while a meeting goes on, when nothing was taken out of the sound: whatever the microphone hears while the others speak,
  /// if much of it is what they say. Whoever answers in between is still there.
  public static func without(_ room: [Word], saidBy others: [Word]) -> [Word] {
    guard let first = room.first, let last = room.last else { return room }
    let near = others.filter { $0.end > first.start - 2 && $0.start < last.end + 1 }
    guard !near.isEmpty else { return room }
    // It arrives a little later, and the model is not exact.
    func isDuring(_ word: Word) -> Bool { near.contains { $0.start - 0.4 < word.end && $0.end + 0.6 > word.start } }
    func isSame(_ word: Word) -> Bool { near.contains { $0.core == word.core && abs($0.start - word.start) < 1 } }
    var result: [Word] = []
    var run: [Word] = []
    func finish() {
      if run.count(where: isSame) * 5 < run.count * 2 { result += run }
      run = []
    }
    for word in room {
      if isDuring(word) {
        // Another sentence can be by somebody else.
        if let before = run.last, before.endsSentence || word.start - before.end > 0.5 { finish() }
        run.append(word)
      } else {
        finish()
        result.append(word)
      }
    }
    finish()
    return result
  }

  /// Whatever is left of it: lines of the room that repeat, word for word and at the same time, what the others just said.
  public static func without(_ room: [Line], echoOf others: [Line]) -> [Line] {
    room.filter { line in
      let near = others.filter { $0.at < line.end + 0.5 && $0.end > line.at - 2 }
      guard !near.isEmpty else { return true }
      let said = words(line.text)
      let heard = near.flatMap { words($0.text) }
      guard !said.isEmpty else { return true }
      let same = Double(inOrder(said, heard)) / Double(said.count)
      // "Ja" and "Genau" people say at the same time all by themselves.
      return said.count < 3 ? true : same < 0.75
    }
  }

  private static func words(_ text: String) -> [String] {
    text.split(whereSeparator: \.isWhitespace).map { Word.core(of: String($0)) }.filter { !$0.isEmpty }
  }

  /// How many words both have in the same order.
  static func inOrder(_ a: [String], _ b: [String]) -> Int {
    var row = [Int](repeating: 0, count: b.count + 1)
    for x in a {
      var corner = 0
      for (index, y) in b.enumerated() {
        let above = row[index + 1]
        row[index + 1] = x == y ? corner + 1 : max(above, row[index])
        corner = above
      }
    }
    return row[b.count]
  }
}
