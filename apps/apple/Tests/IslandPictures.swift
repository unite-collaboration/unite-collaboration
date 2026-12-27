#if os(macOS)
  import AppKit
  import Hearing
  import SwiftUI
  import Testing

  @testable import Unite

  /// The island as people see it on a good screen. The computers at GitHub have neither a camera nor such a screen.
  @Suite @MainActor struct IslandPictures {
    @Test func looksAtAllOfThem() throws {
      let camera = Island.Housing(width: 185, height: 32)
      let voice: [Float] = (0..<24).map { index in
        let near = Float(index) / 23
        return 0.08 + near * (0.45 + 0.42 * abs(sin(Float(index) * 1.7)))
      }
      let quiet = voice.map { _ in Float(0) }
      func look(_ content: Island.Content, _ housing: Island.Housing?, _ levels: [Float], less: Bool = false) -> IslandView.Look {
        .init(
          content: content, housing: housing, bar: 32, title: "Weekly", seconds: 754, levels: levels, hasLessMotion: less, isSolid: true)
      }
      let all: [IslandView.Look] = [camera, nil].flatMap { housing in
        [
          look(.meeting(isPaused: false, isOpen: false), housing, voice), look(.meeting(isPaused: false, isOpen: true), housing, voice),
          look(.meeting(isPaused: true, isOpen: false), housing, quiet), look(.meeting(isPaused: true, isOpen: true), housing, quiet),
          look(.dictation(isWriting: false), housing, voice), look(.note(.transcript), housing, quiet),
          look(.note(.problem(.notAllowed)), housing, quiet), look(.meeting(isPaused: false, isOpen: true), housing, voice, less: true),
        ]
      }
      let picture = Grid(horizontalSpacing: 12, verticalSpacing: 12) {
        ForEach(0..<all.count / 2, id: \.self) { row in
          GridRow {
            ForEach(0..<2, id: \.self) { column in Desk(look: all[row * 2 + column]) }
          }
        }
      }
      .padding(12).background(.white)
      let renderer = ImageRenderer(content: picture)
      renderer.scale = 2
      let image = try #require(renderer.cgImage)
      let data = try #require(NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]))
      Attachment.record(data, named: "50-island.png")
    }
  }

  private struct Desk: View {
    let look: IslandView.Look
    var body: some View {
      ZStack(alignment: .top) {
        LinearGradient(
          colors: [.cyan, .blue, .indigo, .purple], startPoint: .topLeading, endPoint: .bottomTrailing)
        HStack(spacing: 16) {
          Text(verbatim: "unite").bold()
          Text(verbatim: "File")
          Spacer()
          Text(verbatim: "9:41")
        }
        .font(.system(size: 13)).foregroundStyle(.white).padding(.horizontal, 14).frame(height: 32)
        IslandView(look: look).padding(.top, look.housing == nil ? Island.gap : 0)
      }
      .frame(width: 560, height: 200).clipShape(.rect(cornerRadius: 12))
    }
  }
#endif

#if os(iOS)
  import SwiftUI
  import Testing

  @testable import Unite

  @Suite @MainActor struct WidgetPictures {
    @Test func looksAtTheHomeScreen() throws {
      let renderer = ImageRenderer(
        content: RecordCard().padding(16).frame(width: 158, height: 158).background { RecordCard.Ground() }
          .clipShape(.rect(cornerRadius: 24)).padding(24).background(.teal))
      renderer.scale = 3
      Attachment.record(try #require(renderer.uiImage?.pngData()), named: "50-widget.png")
    }
  }
#endif
