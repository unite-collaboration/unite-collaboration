// A machine at GitHub has a small display with large pixels, where a picture of the app would be blurred.
// `screen show` adds a sharp one, makes it the main one and keeps it until it is stopped. `screen window Unite` says which
// window of a program is the largest, for `screencapture -l`. `screen light` and `screen dark` do what the system settings do:
// writing the setting alone tells nobody.
import AppKit

setvbuf(stdout, nil, _IOLBF, 0)

func describe(_ display: CGDirectDisplayID) -> String {
  let mode = CGDisplayCopyDisplayMode(display)
  return "\(display): \(mode?.width ?? 0) × \(mode?.height ?? 0) points, \(mode?.pixelWidth ?? 0) × \(mode?.pixelHeight ?? 0) pixels, "
    + "at \(CGDisplayBounds(display).origin), main: \(CGDisplayIsMain(display) == 1)"
}

func displays() -> [CGDirectDisplayID] {
  var count: UInt32 = 0
  CGGetOnlineDisplayList(0, nil, &count)
  var all = [CGDirectDisplayID](repeating: 0, count: Int(count))
  CGGetOnlineDisplayList(count, &all, &count)
  return all
}

func show() -> CGVirtualDisplay? {
  let (width, height) = (1512, 982)
  let descriptor = CGVirtualDisplayDescriptor()
  descriptor.queue = .main
  descriptor.name = "Sharp"
  descriptor.maxPixelsWide = UInt32(width * 2)
  descriptor.maxPixelsHigh = UInt32(height * 2)
  descriptor.sizeInMillimeters = CGSize(width: 302, height: 196)
  (descriptor.vendorID, descriptor.productID, descriptor.serialNum) = (0x756e, 0x6974, 1)
  let display = CGVirtualDisplay(descriptor: descriptor)
  let settings = CGVirtualDisplaySettings()
  settings.hiDPI = 1
  settings.modes = [CGVirtualDisplayMode(width: UInt(width), height: UInt(height), refreshRate: 60)]
  guard let display, display.displayID != 0, display.apply(settings) else { return nil }
  return display
}

switch CommandLine.arguments.dropFirst().first {
case "show":
  print("Before", displays().map(describe))
  let display = show()
  RunLoop.main.run(until: .now + 3)
  guard let display else {
    print("There is no sharp display")
    exit(1)
  }
  // The one that begins at zero is the main one.
  var change: CGDisplayConfigRef?
  CGBeginDisplayConfiguration(&change)
  CGConfigureDisplayOrigin(change, display.displayID, 0, 0)
  for other in displays() where other != display.displayID { CGConfigureDisplayOrigin(change, other, 1512, 0) }
  print("Moved", CGCompleteDisplayConfiguration(change, .forSession).rawValue)
  RunLoop.main.run(until: .now + 2)
  print("After", displays().map(describe))
  withExtendedLifetime(display) { RunLoop.main.run() }
case "light", "dark":
  let isDark = CommandLine.arguments[1] == "dark"
  let skyLight = dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_NOW)
  guard let set = dlsym(skyLight, "SLSSetAppearanceThemeLegacy"), let get = dlsym(skyLight, "SLSGetAppearanceThemeLegacy") else {
    print("The system cannot be asked for light or dark")
    exit(1)
  }
  unsafeBitCast(set, to: (@convention(c) (Bool) -> Void).self)(isDark)
  RunLoop.main.run(until: .now + 2)
  let isNow = unsafeBitCast(get, to: (@convention(c) () -> Bool).self)()
  print("Dark: \(isNow)")
  exit(isNow == isDark ? 0 : 1)
case "window":
  let owner = CommandLine.arguments.dropFirst(2).first
  let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  let windows = all.compactMap { window -> (id: Int, size: CGRect)? in
    guard window[kCGWindowOwnerName as String] as? String == owner, window[kCGWindowLayer as String] as? Int == 0,
      let id = window[kCGWindowNumber as String] as? Int,
      let size = (window[kCGWindowBounds as String] as? NSDictionary).flatMap({ CGRect(dictionaryRepresentation: $0) })
    else { return nil }
    return (id, size)
  }
  guard let largest = windows.max(by: { $0.size.width * $0.size.height < $1.size.width * $1.size.height }) else {
    FileHandle.standardError.write(Data("No window of \(owner ?? ""): \(Set(all.compactMap { $0[kCGWindowOwnerName as String] as? String }))\n".utf8))
    exit(1)
  }
  FileHandle.standardError.write(Data("\(largest.size)\n".utf8))
  print(largest.id)
default:
  print("screen show, screen light, screen dark, or screen window <program>")
  exit(1)
}
