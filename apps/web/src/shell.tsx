import type { Actor } from "@unite/contracts";
import { UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Board } from "./board";
import { DocumentList } from "./document-list";
import { DocumentPage } from "./document-page";
import { FileList } from "./file-list";
import { FilePage } from "./file-page";
import { Badge } from "./presence";
import { Profile } from "./profile";
import { useRoute } from "./route";
import { Search } from "./search-dialog";
import { SignIn } from "./sign-in";
import { useSync } from "./use-sync";

const pages = [
  { name: "Tasks", href: "#/tasks" },
  { name: "Documents", href: "#/documents" },
  { name: "Files", href: "#/files" },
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
  switch (section) {
    case "documents":
      return id ? <DocumentPage key={id} id={id} /> : <DocumentList />;
    case "files":
      return id ? <FilePage key={id} id={id} /> : <FileList />;
    case "profile":
      return <Profile />;
    default:
      return <Board openId={id} />;
  }
}

function Header() {
  const route = useRoute();
  const { status, pendingCount, presence, actors, uploadProblem } = useSync();
  const present = actors.filter(({ id }) => presence.some(({ actorId }) => actorId === id));
  return (
    <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
      <h1 className="font-semibold">unite</h1>
      <nav className="flex gap-1 text-sm">
        {pages.map(({ name, href }) => (
          <a
            key={href}
            href={href}
            aria-current={route.startsWith(href) ? "page" : undefined}
            className="rounded-lg px-2 py-1 text-muted-foreground hover:text-foreground aria-[current]:bg-muted aria-[current]:text-foreground"
          >
            {name}
          </a>
        ))}
      </nav>
      <Search />
      <div className="flex flex-wrap gap-1 empty:hidden">
        {present.map((actor) => (
          <Badge key={actor.id} actor={actor} />
        ))}
      </div>
      <p role="status" className="ml-auto text-muted-foreground text-sm">
        {status === "online" ? "Online" : "Offline"}
        {pendingCount > 0 && `, ${pendingCount} to sync`}
      </p>
      <a
        href="#/profile"
        aria-label="Profile"
        aria-current={route === "#/profile" ? "page" : undefined}
        className="grid size-8 place-items-center rounded-full bg-muted"
      >
        <UserIcon aria-hidden="true" className="size-4" />
      </a>
      {uploadProblem && (
        <p role="alert" className="w-full text-destructive text-sm">
          Files cannot be uploaded at the moment and stay on this device. {uploadProblem}
        </p>
      )}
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
          <span className="block text-muted-foreground">
            {Object.values(mutation.data).join(", ")}
          </span>
        )}
      </p>
      <Button variant="outline" size="sm" onClick={() => void client.dismissRejected(mutation.id)}>
        Dismiss
      </Button>
    </div>
  ));
}
