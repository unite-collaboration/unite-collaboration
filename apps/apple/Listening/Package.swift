// swift-tools-version: 6.2
import PackageDescription

/// `Hearing` decides everything that needs neither a microphone nor a model, so it is tested anywhere, also on Linux:
/// `swift test`. `Ears` is what only the devices of Apple have.
let package = Package(
  name: "Listening",
  platforms: [.macOS(.v15), .iOS("17.4")],
  products: [.library(name: "Hearing", targets: ["Hearing"])],
  targets: [
    .target(name: "Hearing"),
    .testTarget(name: "HearingTests", dependencies: ["Hearing"]),
  ]
)

#if os(macOS)
  package.products.append(.library(name: "Ears", targets: ["Ears"]))
  // Exactly this one: what the models give back is measured with it. Without its voices and its engine for numbers.
  package.dependencies.append(
    .package(url: "https://github.com/FluidInference/FluidAudio.git", exact: "0.18.8", traits: ["Diarizer"]))
  package.targets += [
    .target(name: "Ears", dependencies: ["Hearing", .product(name: "FluidAudio", package: "FluidAudio")]),
    .testTarget(name: "EarsTests", dependencies: ["Ears"]),
  ]
#endif
