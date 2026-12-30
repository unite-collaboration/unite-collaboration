import Testing

@testable import Hearing

@Suite("The key with the globe")
struct GlobeTests {
  @Test("A tap begins, and another one ends")
  func tap() {
    var globe = Globe()
    globe.down(typed: 7)
    #expect(globe.up(typed: 7) == [.press, .release])
    #expect(globe.held(typed: 7) == [])
    globe.down(typed: 7)
    #expect(globe.up(typed: 7) == [.press, .release])
  }

  @Test("Held while somebody speaks")
  func hold() {
    var globe = Globe()
    globe.down(typed: 0)
    #expect(globe.held(typed: 0) == [.press])
    #expect(globe.held(typed: 0) == [])
    #expect(globe.up(typed: 0) == [.release])
  }

  @Test("With another key, it is not for us")
  func others() {
    var globe = Globe()
    globe.down(typed: 1)
    #expect(globe.up(typed: 2) == [])
    globe.down(typed: 2)
    #expect(globe.held(typed: 3) == [])
    #expect(globe.up(typed: 3) == [])
    globe.down(typed: 3)
    #expect(globe.held(typed: 3) == [.press])
    #expect(globe.up(typed: 4) == [.cancel])
    globe.down(typed: 4)
    #expect(globe.other() == [])
    #expect(globe.up(typed: 4) == [])
  }
}
