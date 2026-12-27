import Foundation

/// Takes out what nobody wants to read: "ähm", words that were begun and not finished, and small words said twice. What could
/// mean something stays, because a transcript that leaves something out is worse than one with an "äh" too many.
public enum Cleaning {
  public static func clean(_ text: String) -> String {
    text.split(separator: "\n", omittingEmptySubsequences: false)
      .map { line in
        clean(line.split(whereSeparator: \.isWhitespace).map { Word(String($0), 0, 0) }).map(\.text)
          .joined(separator: " ")
      }
      .joined(separator: "\n")
  }

  public static func clean(_ words: [Word]) -> [Word] {
    withoutRepeats(withoutFillers(words))
  }

  // MARK: Fillers

  /// Not a word in any of the languages. "eh" is one in German, "mhm" means yes, and "ah" says something.
  private static let sounds: Set<String> = ["äh", "ähm", "äm", "öh", "öhm", "ehm", "uh", "uhm", "hm", "euh", "erm"]

  /// However long somebody drew it out: "Äähhm".
  static func isSound(_ core: String) -> Bool {
    // "mm" is a millimetre.
    if core.count > 2, core.allSatisfy({ $0 == "m" }) { return true }
    var short = ""
    for letter in core where letter != short.last { short.append(letter) }
    return sounds.contains(short)
  }

  private static func isFiller(_ word: Word, at index: Int, in words: [Word]) -> Bool {
    // "a.m.", "Uh-huh" and whatever else has something in it are words.
    let core = word.core
    if isSound(core) { return true }
    // The model has never seen "ähm" written, and takes the closest word. "Im das" is not German, so nobody has said it.
    if core == "im", index + 1 < words.count {
      let next = words[index + 1]
      return next.text.first?.isLowercase == true && neverAfterIm.contains(next.core)
    }
    // "um 10 Uhr" is German, and "er" as well.
    return (core == "um" || core == "er") && isEnglish(around: index, in: words)
  }

  private static let neverAfterIm: Set<String> = [
    "der", "die", "das", "den", "dem", "ein", "eine", "einen", "einem", "ich", "wir", "du", "er", "sie", "es", "ihr", "man", "und",
    "aber", "wenn", "weil", "dass", "ist", "sind", "haben", "nicht",
  ]

  private static func withoutFillers(_ words: [Word]) -> [Word] {
    var kept: [Word] = []
    var begins = false
    for (index, word) in words.enumerated() {
      guard isFiller(word, at: index, in: words) else {
        var word = word
        if begins { word.text = capitalized(word.text) }
        begins = false
        kept.append(word)
        continue
      }
      // The next word takes its place at the beginning of a sentence.
      if kept.last?.endsSentence ?? true { begins = begins || word.text.first?.isUppercase == true }
      guard var last = kept.popLast() else { continue }
      if word.endsSentence, !last.endsSentence {
        last.text = withoutComma(last.text) + String(word.text.last { ".?!…".contains($0) } ?? ".")
      } else if last.text.hasSuffix(","), cannotEnd.contains(last.core) {
        // "Wir, ähm, gehen": without the sound, there is no pause to write down.
        last.text = withoutComma(last.text)
      }
      kept.append(last)
    }
    return kept
  }

  private static func withoutComma(_ text: String) -> String {
    text.hasSuffix(",") ? String(text.dropLast()) : text
  }

  private static func capitalized(_ text: String) -> String {
    guard let place = text.firstIndex(where: \.isLetter) else { return text }
    // "iPhone" and "e.on" are written as they are.
    guard text[text.index(after: place)...].first(where: \.isLetter)?.isUppercase != true else { return text }
    return text.replacingCharacters(in: place...place, with: text[place].uppercased())
  }

  /// No part of a sentence ends with one of these.
  private static let cannotEnd: Set<String> = [
    "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "ich", "wir", "du", "er", "sie", "es",
    "ihr", "man", "und", "oder", "aber", "mit", "von", "für", "in", "im", "auf", "zu", "zum", "zur", "am", "bei", "wenn", "weil",
    "dass", "the", "a", "an", "i", "we", "you", "he", "she", "they", "and", "or", "but", "to", "of", "for", "with", "at", "if",
    "because", "my", "our", "your", "should", "would", "could",
  ]

  // MARK: Repeats

  /// Only words of which nobody says two in a row on purpose. "die, die" and "that that" are correct.
  private static let repeatable: Set<String> = [
    "ich", "wir", "und", "aber", "ein", "eine", "einen", "für", "von", "mit", "wenn", "weil", "dass", "i", "we", "and", "the", "a",
    "to", "of", "for", "with", "but", "if",
  ]

  private static func withoutRepeats(_ words: [Word]) -> [Word] {
    var kept: [Word] = []
    for word in words {
      guard let last = kept.last else {
        kept.append(word)
        continue
      }
      let isSame = last.core == word.core && repeatable.contains(last.core) && isOpen(last.text)
      if isSame || isBeginning(last.text, of: word.text) {
        var word = word
        if last.text.first?.isUppercase == true { word.text = capitalized(word.text) }
        word.start = last.start
        kept[kept.count - 1] = word
      } else {
        kept.append(word)
      }
    }
    return kept
  }

  private static func isOpen(_ text: String) -> Bool { text.last.map { $0.isLetter || ",-–…".contains($0) } ?? false }

  /// "W- Wir". Not "Vor- und Nachteile".
  private static func isBeginning(_ part: String, of whole: String) -> Bool {
    guard let end = part.last, "-–".contains(end) else { return false }
    let (part, whole) = (Word.core(of: part), Word.core(of: whole))
    return !part.isEmpty && part.count < whole.count && whole.hasPrefix(part)
  }

  // MARK: Language

  private static let english: Set<String> = [
    "the", "and", "is", "you", "that", "of", "to", "it", "we", "for", "this", "are", "with", "have", "i", "be", "not", "what", "they",
    "but", "at", "can", "just", "like", "yes", "yeah", "well", "think", "there", "would", "should", "my", "your", "i'm", "it's",
    "don't", "let's", "that's", "we're", "from", "about", "know",
  ]
  /// Words of other languages in which "um" or "er" is one, too.
  private static let others: Set<String> = [
    "der", "die", "das", "und", "ist", "nicht", "ich", "wir", "ein", "eine", "zu", "mit", "auf", "für", "sie", "es", "den", "dem",
    "haben", "auch", "uhr", "aber", "dass", "wie", "von", "im", "sich", "noch", "ja", "nein", "hat", "sind", "bei", "geht", "uns",
    "que", "não", "uma", "para", "com", "é", "de", "het", "een", "van", "og", "det", "som", "på", "ikke", "vil", "har", "en",
  ]

  static func isEnglish(around index: Int, in words: [Word]) -> Bool {
    let near = words[max(0, index - 20)..<min(words.count, index + 21)].map(\.core)
    let count = near.count(where: english.contains)
    return count > near.count(where: others.contains)
  }
}
