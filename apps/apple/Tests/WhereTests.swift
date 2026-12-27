#if os(iOS)
  import Foundation
  import ObjectiveC
  import Testing

  /// Only for looking up where the app stopped once, from the distance to a function the report names.
  @Test func saysWhereItStopped() throws {
    let known = try #require(class_getMethodImplementation(NSClassFromString("__NSArrayM"), NSSelectorFromString("objectAtIndex:")))
    let place = UInt(bitPattern: unsafeBitCast(known, to: UnsafeRawPointer.self)) &+ (0x1_80f3_e668 - 6_446_253_880)
    func name(_ address: UInt) -> String {
      var info = Dl_info()
      guard dladdr(UnsafeRawPointer(bitPattern: address), &info) != 0 else { return "?" }
      let image = info.dli_fname.map { String(cString: $0) } ?? "?"
      return "\(image) \(info.dli_sname.map { String(cString: $0) } ?? "?") +\(address - UInt(bitPattern: info.dli_saddr))"
    }
    print("WHERE known \(name(UInt(bitPattern: unsafeBitCast(known, to: UnsafeRawPointer.self))))")
    print("WHERE place \(name(place))")
    guard name(place) != "?" else { return }
    for offset in stride(from: -600, through: 40, by: 4) {
      let address = UInt(bitPattern: Int(bitPattern: place) + offset)
      let word = UnsafePointer<UInt32>(bitPattern: address)!.pointee
      var line = "WHERE \(offset) \(String(word, radix: 16))"
      // Whatever it calls.
      if word >> 26 == 0b100101 || word >> 26 == 0b000101 {
        let jump = Int(Int32(bitPattern: word << 6) >> 6) * 4
        line += " -> " + name(UInt(bitPattern: Int(bitPattern: address) + jump))
      }
      print(line)
    }
  }
#endif
