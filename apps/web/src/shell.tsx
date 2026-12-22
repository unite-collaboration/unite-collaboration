import type { Actor } from "@unite/contracts";
import { Board } from "./board";
import { DocumentList } from "./document-list";
import { DocumentPage } from "./document-page";
import { Badge } from "./presence";
import { useRoute } from "./route";
import { SignIn } from "./sign-in";
import { useSync } from "./use-sync";

const pages = [
  { name: "Tasks", href: "#/tasks" },
  { name: "Documents", href: "#/documents" },
];

export function Shell({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const client = useSync();
  if (client.status === "signed-out") {
    return (
      <SignIn
        onSignIn={(actor) => {
          onSignIn(actor);
          client.requestSync();
        }}
      />
    );
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <Rejections />
      <Page />
    </div>
  );
}

function Page() {
  const [, section, id] = useRoute().split("/");
  if (section !== "documents") return <Board />;
  return id ? <DocumentPage key={id} id={id} /> : <DocumentList />;
}

function Header() {
  const route = useRoute();
  const { status, pendingCount, presence, actors } = useSync();
  const present = actors.filter(({ id }) => presence.some(({ actorId }) => actorId === id));
  return (
    <header className="flex flex-wrap items-center gap-3 border-neutral-200 border-b px-4 py-3">
      <h1 className="font-semibold">unite</h1>
      <nav className="flex gap-3 text-sm">
        {pages.map(({ name, href }) => (
          <a
            key={href}
            href={href}
            aria-current={route.startsWith(href) ? "page" : undefined}
            className="aria-[current]:font-medium aria-[current]:underline"
          >
            {name}
          </a>
        ))}
      </nav>
      <div className="flex gap-1">
        {present.map((actor) => (
          <Badge key={actor.id} actor={actor} />
        ))}
      </div>
      <p role="status" className="ml-auto text-neutral-600 text-sm">
        {status === "online" ? "Online" : "Offline"}
        {pendingCount > 0 && `, ${pendingCount} to sync`}
      </p>
    </header>
  );
}

/** Work must never disappear silently, so refused changes stay here until dismissed. */
function Rejections() {
  const client = useSync();
  return client.rejected.map(({ mutation, reason }) => (
    <div key={mutation.id} role="alert" className="flex gap-3 bg-amber-100 px-4 py-2 text-sm">
      <p className="flex-1">
        A change could not be saved: {reason}
        {"data" in mutation && (
          <span className="block text-neutral-600">{Object.values(mutation.data).join(", ")}</span>
        )}
      </p>
      <button
        type="button"
        className="underline"
        onClick={() => void client.dismissRejected(mutation.id)}
      >
        Dismiss
      </button>
    </div>
  ));
}
