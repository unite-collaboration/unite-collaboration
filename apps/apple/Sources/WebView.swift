import SwiftUI
import WebKit

/// Shows the page of a session. The session keeps it, so that nothing is lost when another account is shown.
#if os(macOS)
  struct WebView: NSViewRepresentable {
    let webView: WKWebView
    func makeNSView(context _: Context) -> WKWebView { webView }
    func updateNSView(_: WKWebView, context _: Context) {}
  }
#else
  struct WebView: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context _: Context) -> WKWebView { webView }
    func updateUIView(_: WKWebView, context _: Context) {}
  }
#endif
