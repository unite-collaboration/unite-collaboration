import Foundation
import Testing

@testable import Hearing

private struct TwoPeople: Listener {
  func understand(_ sounds: [Track: URL]) async throws -> Understood {
    let (me, other) = (VoiceKey(.room, 0), VoiceKey(.others, 0))
    func print(_ index: Int) -> Voiceprint { Voiceprint((0..<8).map { $0 == index ? 1 : 0.05 }, seconds: 20) }
    return Understood(
      lines: [Line(at: 0, end: 1, voice: me, text: "Hallo."), Line(at: 1.5, end: 2, voice: other, text: "Servus!")],
      voices: [.init(key: me, print: print(0), seconds: 20), .init(key: other, print: print(1), seconds: 20)], isOnline: true)
  }
}

@Suite("Desk") @MainActor final class DeskTests {
  let folder = FileManager.default.temporaryDirectory.appending(path: "unite-\(UUID().uuidString)")
  let capture = FakeCapture()
  let desk: Desk

  init() {
    desk = Desk(
      recorder: Recorder(folder: folder.appending(path: "recordings"), capture: capture, listener: TwoPeople()),
      voices: VoiceStore(folder: folder.appending(path: "voices")))
  }
  deinit { try? FileManager.default.removeItem(at: folder) }

  private func ask(_ message: String, _ account: String = "one", isMain: Bool = true) async -> Any? {
    let text = await desk.answer(Data(message.utf8), of: account, isMain: isMain)
    let value = try? JSONSerialization.jsonObject(with: Data(text.utf8), options: .fragmentsAllowed)
    return value is NSNull ? nil : value
  }
  private func state(_ account: String = "one", isMain: Bool = true) async -> [String: Any] {
    await ask(#"{"action":"state"}"#, account, isMain: isMain) as! [String: Any]
  }

  private func known(_ account: String = "one") async -> Int {
    ((await ask(#"{"action":"voices"}"#, account) as! [String: Any])["voices"] as! [Any]).count
  }

  @Test("A recording from the lock screen belongs to no meeting until the first page finds one") func loose() async {
    await desk.recorder.start(account: "one", meeting: "", title: "")
    #expect((await state()["recording"] as? [String: Any])?["meetingId"] as? String == "")
    #expect(await state(isMain: false)["recording"] == nil)
    #expect(await state(isMain: false)["isBusy"] as? Bool == true)
    let id = desk.recorder.current!.id
    #expect(await ask(#"{"action":"assign","id":"\#(id)","meetingId":"m9"}"#, isMain: false) == nil)
    #expect(await ask(#"{"action":"assign","id":"\#(id)","meetingId":"m9"}"#, "two") == nil)
    #expect(await ask(#"{"action":"assign","id":"\#(id)","meetingId":"m9"}"#) as? Bool == true)
    #expect((await state(isMain: false)["recording"] as? [String: Any])?["meetingId"] as? String == "m9")
  }

  @Test("A file becomes a transcript like any recording") func files() async throws {
    let desk = Desk(
      recorder: Recorder(folder: folder.appending(path: "files"), capture: capture, listener: TwoPeople()),
      voices: VoiceStore(folder: folder.appending(path: "voices")),
      incoming: Incoming(folder: folder.appending(path: "incoming")) { file, sound in
        guard try Data(contentsOf: file) == Data("sound".utf8), file.pathExtension == "m4a" else { throw Problem.unreadable }
        let target = try SoundFile(sound)
        try target.write([Float](repeating: 0.1, count: soundRate * 5))
        try target.close()
        return target.seconds
      })
    func ask(_ message: String, _ account: String = "one") async -> Any? {
      let text = await desk.answer(Data(message.utf8), of: account)
      let value = try? JSONSerialization.jsonObject(with: Data(text.utf8), options: .fragmentsAllowed)
      return value is NSNull ? nil : value
    }
    #expect(((await ask(#"{"action":"state"}"#) as! [String: Any])["skills"] as! [String]).contains("files"))
    let begin = #"{"action":"bring","meetingId":"m1","title":"Weekly","name":"../../Memo 1.M4A","startedAt":86400000}"#
    func piece(_ text: String) -> String { Data(text.utf8).base64EncodedString() }

    let id = try #require(await ask(begin) as? String)
    #expect(await ask(#"{"action":"part","id":"\#(id)","data":"\#(piece("sound"))"}"#, "two") as? Bool == false)
    #expect(await ask(#"{"action":"part","id":"\#(id)","data":"\#(piece("sou"))"}"#) as? Bool == true)
    #expect(await ask(#"{"action":"part","id":"\#(id)","data":"\#(piece("nd"))"}"#) as? Bool == true)
    #expect(await ask(#"{"action":"brought","id":"\#(id)"}"#) as? String == "")
    await desk.recorder.finishWork()
    let result = try #require(await ask(#"{"action":"result","id":"\#(id)"}"#) as? [String: Any])
    #expect(result["meetingId"] as? String == "m1")
    #expect(result["startedAt"] as? Double == 86_400_000)
    #expect(result["seconds"] as? Double == 5)

    let broken = try #require(await ask(begin) as? String)
    _ = await ask(#"{"action":"part","id":"\#(broken)","data":"\#(piece("nonsense"))"}"#)
    #expect(await ask(#"{"action":"brought","id":"\#(broken)"}"#) as? String == "unreadable")
    let left = try #require(await ask(begin) as? String)
    _ = await ask(#"{"action":"leave","id":"\#(left)"}"#)
    #expect(await ask(#"{"action":"brought","id":"\#(left)"}"#) as? String == "failed")
    #expect((try FileManager.default.contentsOfDirectory(atPath: folder.appending(path: "incoming").path)).isEmpty)
    #expect(desk.recorder.recordings.all().count == 1)
  }

  @Test("Nothing of a file stays when somebody signs out while it is read") func signedOutMeanwhile() async throws {
    let (started, start) = AsyncStream.makeStream(of: Void.self)
    let (allowed, allow) = AsyncStream.makeStream(of: Void.self)
    let desk = Desk(
      recorder: Recorder(folder: folder.appending(path: "files"), capture: capture, listener: TwoPeople()),
      voices: VoiceStore(folder: folder.appending(path: "voices")),
      incoming: Incoming(folder: folder.appending(path: "incoming")) { _, sound in
        let target = try SoundFile(sound)
        try target.write([Float](repeating: 0.1, count: soundRate * 5))
        try target.close()
        start.finish()
        for await _ in allowed {}
        return target.seconds
      })
    let begun = await desk.answer(Data(#"{"action":"bring","meetingId":"m1","name":"list.m3u8"}"#.utf8), of: "one")
    let id = try #require(try JSONSerialization.jsonObject(with: Data(begun.utf8), options: .fragmentsAllowed) as? String)
    async let answer = desk.answer(Data(#"{"action":"brought","id":"\#(id)"}"#.utf8), of: "one")
    for await _ in started {}
    await desk.forget("one")
    allow.finish()
    #expect(await answer == #""failed""#)
    #expect(desk.recorder.recordings.all().isEmpty)
    #expect((try FileManager.default.contentsOfDirectory(atPath: folder.appending(path: "incoming").path)).isEmpty)
  }

  @Test("In a meeting where somebody does not want it, no voice is compared or kept") func quiet() async throws {
    let person = #"{"kind":"contact","id":"c","name":"Ben"}"#
    let first = await record("m1")
    _ = await ask(#"{"action":"keep","id":"\#(first)","labels":{"others-0":"Person 2"}}"#)
    #expect(await ask(#"{"action":"learn","meetingId":"m1","speaker":"Person 2","person":\#(person)}"#) as? Bool == true)
    _ = await ask(#"{"action":"quiet","meetingId":"m2","isOn":true}"#)
    #expect(await state()["quiet"] as? [String] == ["m2"])
    let id = await record("m2")
    let result = try #require(await ask(#"{"action":"result","id":"\#(id)","people":[\#(person)]}"#) as? [String: Any])
    #expect((result["voices"] as! [[String: Any]]).allSatisfy { $0["person"] == nil })
    #expect(!(result["lines"] as! [Any]).isEmpty)
    _ = await ask(#"{"action":"keep","id":"\#(id)","labels":{"others-0":"Person 2"}}"#)
    #expect(await ask(#"{"action":"learn","meetingId":"m2","speaker":"Person 2","person":\#(person)}"#) as? Bool == false)
    _ = await ask(#"{"action":"forgetMeeting","meetingId":"m2"}"#)
    #expect(await state()["quiet"] as? [String] == ["m2"])
    _ = await ask(#"{"action":"quiet","meetingId":"m2","isOn":false}"#)
    #expect(await state()["quiet"] as? [String] == [])
  }

  @Test("Who does not want voices to be recognized") func off() async {
    _ = await ask(#"{"action":"recognize","isOn":false}"#)
    let id = await record("m1")
    #expect(await ask(#"{"action":"keep","id":"\#(id)","labels":{"room-0":"Person 1"}}"#) as? Bool == true)
    let person = #"{"kind":"member","id":"a","name":"Anna"}"#
    #expect(await ask(#"{"action":"learn","meetingId":"m1","speaker":"Person 1","person":\#(person)}"#) as? Bool == false)
    #expect((await ask(#"{"action":"voices"}"#) as! [String: Any])["isOn"] as? Bool == false)
    #expect(await known() == 0)
  }

  private func record(_ meeting: String) async -> String {
    #expect(await ask(#"{"action":"start","meetingId":"\#(meeting)","title":"Weekly"}"#) as? Bool == true)
    capture.hear(3)
    _ = await ask(#"{"action":"stop"}"#)
    await desk.recorder.finishWork()
    return ((await state()["done"] as! [[String: Any]]).last!["id"]) as! String
  }

  @Test("A whole meeting, and the next one with the same people")
  func whole() async throws {
    let id = await record("m1")
    var result = try #require(await ask(#"{"action":"result","id":"\#(id)"}"#) as? [String: Any])
    #expect(result["meetingId"] as? String == "m1")
    #expect(result["isOnline"] as? Bool == true)
    let lines = result["lines"] as! [[String: Any]]
    #expect(lines.map { $0["voice"] as? String } == ["room-0", "others-0"])
    #expect(lines.map { $0["text"] as? String } == ["Hallo.", "Servus!"])
    var voices = result["voices"] as! [[String: Any]]
    #expect(voices.allSatisfy { $0["person"] == nil })
    #expect(abs((result["startedAt"] as! Double) / 1_000 - Date().timeIntervalSince1970) < 60)

    // The same answer again, for example if the page was closed in between.
    let again = await ask(#"{"action":"result","id":"\#(id)"}"#) as! [String: Any]
    #expect((again["lines"] as! [[String: Any]]).map { $0["id"] as? String } == lines.map { $0["id"] as? String })

    #expect(await ask(#"{"action":"keep","id":"\#(id)","labels":{"room-0":"Person 1","others-0":"Person 2"}}"#) as? Bool == true)
    #expect((await state()["done"] as! [Any]).isEmpty)
    #expect(desk.recorder.recordings.all().isEmpty)
    let person = #"{"kind":"contact","id":"c","name":"Ben"}"#
    #expect(
      await ask(#"{"action":"learn","meetingId":"m1","speaker":"Person 2","label":"Ben","person":\#(person)}"#) as? Bool == true)
    #expect(await ask(#"{"action":"learn","meetingId":"nowhere","speaker":"Person 2","person":\#(person)}"#) as? Bool == false)

    let next = await record("m2")
    result = await ask(#"{"action":"result","id":"\#(next)","people":[\#(person)]}"#) as! [String: Any]
    voices = result["voices"] as! [[String: Any]]
    #expect((voices[1]["person"] as? [String: Any])?["id"] as? String == "c")
    #expect(voices[0]["person"] == nil)
    _ = await ask(#"{"action":"remove","id":"\#(next)"}"#)

    #expect(await known() == 1)
    let ben = ((await ask(#"{"action":"voices"}"#) as! [String: Any])["voices"] as! [[String: Any]])[0]
    #expect(ben["meetings"] as? Int == 1)
    #expect((ben["seconds"] as! Double) >= VoiceBook.enough)
    #expect(await known("two") == 0)
    // The transcript is deleted, so nobody can be named from it any longer. Ben stays.
    _ = await ask(#"{"action":"forgetMeeting","meetingId":"m1"}"#)
    #expect(await ask(#"{"action":"learn","meetingId":"m1","speaker":"Person 1","person":\#(person)}"#) as? Bool == false)
    #expect(await known() == 1)
    _ = await ask(#"{"action":"forgetVoice","person":\#(person)}"#)
    #expect(await known() == 0)
  }

  @Test("Another account only hears that somebody records")
  func accounts() async throws {
    let id = await record("m1")
    #expect(await ask(#"{"action":"start","meetingId":"secret"}"#) as? Bool == true)
    let other = await state("two")
    #expect(other["recording"] == nil)
    #expect(other["isBusy"] as? Bool == true)
    #expect((other["done"] as! [Any]).isEmpty)
    #expect(!(await desk.answer(Data(#"{"action":"state"}"#.utf8), of: "two")).contains("secret"))
    for deed in ["result", "keep", "remove", "retry"] {
      _ = await ask(#"{"action":"\#(deed)","id":"\#(id)","labels":{}}"#, "two")
    }
    #expect(await ask(#"{"action":"result","id":"\#(id)"}"#, "two") == nil)
    for deed in ["pause", "stop", "discard", "resume"] { #expect(await ask(#"{"action":"\#(deed)"}"#, "two") == nil) }
    #expect(desk.recorder.phase == .recording)
    #expect((await state()["done"] as! [Any]).count == 1)
    #expect(await ask(#"{"action":"start","meetingId":"m"}"#, "two") as? Bool == false)
    _ = await ask(#"{"action":"forget"}"#, "two")
    #expect(desk.recorder.phase == .recording)
    _ = await ask(#"{"action":"forget"}"#)
    #expect(desk.recorder.phase == .idle)
    #expect(desk.recorder.recordings.all().isEmpty)
  }

  @Test("A second window takes nothing")
  func windows() async {
    let id = await record("m1")
    #expect((await state(isMain: false)["done"] as! [Any]).isEmpty)
    #expect(await ask(#"{"action":"result","id":"\#(id)"}"#, isMain: false) == nil)
    #expect(await ask(#"{"action":"keep","id":"\#(id)","labels":{}}"#, isMain: false) == nil)
    #expect((await state()["done"] as! [Any]).count == 1)
  }

  @Test("Nonsense is no danger", arguments: [
    "", "null", "[]", "{}", #"{"action":"else"}"#, #"{"action":"start"}"#, #"{"action":"result","id":"../../x"}"#,
    #"{"action":"learn"}"#, #"{"action":"keep"}"#, #"{"action":"dictation","isOn":true}"#,
  ])
  func nonsense(message: String) async {
    #expect(await ask(message) == nil)
    #expect(desk.recorder.phase == .idle)
  }

  @Test("Models, dictation and problems")
  func rest() async {
    desk.modelState = { .loading(0.456) }
    #expect((await state()["model"] as! [String: Any])["progress"] as? Double == 0.46)
    desk.modelState = { .failed(.full) }
    #expect(await state()["problem"] as? String == "full")
    desk.modelState = { .ready }
    #expect(await state()["dictation"] == nil)
    var now = Desk.DictationState(isOn: false, hotkey: .standard, isAllowed: false)
    desk.dictation = { now }
    desk.changeDictation = { (now.isOn, now.hotkey) = ($0, $1); return true }
    #expect(await ask(#"{"action":"dictation","isOn":true}"#) as? Bool == true)
    #expect(now.isOn && now.hotkey == .standard)
    #expect(
      await ask(#"{"action":"dictation","hotkey":{"code":3,"alt":false,"ctrl":false,"meta":false,"shift":true}}"#) as? Bool == false)
    #expect(now.hotkey == .standard)
    capture.problem = .notAllowed
    #expect(await ask(#"{"action":"start","meetingId":"m"}"#) as? Bool == false)
    #expect(await state()["problem"] as? String == "notAllowed")
    _ = await ask(#"{"action":"dismiss"}"#)
    #expect(await state()["problem"] == nil)
  }
}
