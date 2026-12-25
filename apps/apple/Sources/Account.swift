import Foundation

/// One person on one server. Two accounts share nothing, even on the same server.
struct Account: Codable, Identifiable, Hashable, Sendable {
  /// Also names where WebKit keeps the cookies and the copy of the workspace.
  let id: UUID
  let server: ServerAddress
  /// Who is signed in, to tell accounts apart. Nobody after signing out.
  var person: String?
  /// Where they were last, to go on there at the next start.
  var page: String?

  var title: String { person ?? server.name }
}
