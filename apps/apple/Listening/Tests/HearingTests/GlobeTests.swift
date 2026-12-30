import Testing

@testable import Hearing

@Suite("The key with the globe")
struct GlobeTests {
  @Test("A tap begins, and another one ends")
  func tap() {
    var globe = Globe()
    for _ in 1...2 {
      globe.down()
      #expect(globe.up() == [.press, .release])
      #expect(globe.held() == [])
      #expect(globe.up() == [])
    }
  }

  @Test("Held while somebody speaks")
  func hold() {
    var globe = Globe()
    globe.down()
    #expect(globe.held() == [.press])
    #expect(globe.held() == [])
    #expect(globe.up() == [.release])
  }

  @Test("With another key, it is not for us")
  func others() {
    var globe = Globe()
    #expect(globe.other() == [])
    globe.down()
    #expect(globe.other() == [])
    #expect(globe.held() == [])
    #expect(globe.up() == [])
    globe.down()
    #expect(globe.held() == [.press])
    #expect(globe.other() == [.cancel])
    #expect(globe.other() == [])
    #expect(globe.up() == [])
    globe.down()
    #expect(globe.up() == [.press, .release])
  }
}
