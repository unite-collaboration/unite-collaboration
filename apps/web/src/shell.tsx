import type { Actor } from "@unite/contracts";
import { InboxIcon, UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileList } from "./file-list";
import { FilePage } from "./file-page";
import { Forecast } from "./forecast";
import { Inbox, OpenNews } from "./inbox";
import { sections } from "./links";
import { LoadingNote, LoadingPage } from "./loading";
import { Badge } from "./presence";
import { Profile } from "./profile";
import { RecordList } from "./record-list";
import { RecordPage } from "./record-page";
import { useAddress, useRoute } from "./route";
import { Search } from "./search-dialog";
import { SignIn } from "./sign-in";
import { TasksPage } from "./tasks-page";
import { Trash } from "./trash";
import { useInbox } from "./use-inbox";
import { useLoading } from "./use-loading";
import { useKeepPush } from "./use-push";
import { useSync } from "./use-sync";

const pages = [...Object.keys(sections), "trash"].map((name) => ({
  name: name.charAt(0).toUpperCase() + name.slice(1),
  href: `#/${name}`,
}));

export function Shell({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const client = useSync();
  const { loading, isFirst } = useLoading();
  useKeepPush();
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
      {loading && !isFirst && <LoadingNote {...loading} />}
      {loading && isFirst ? <LoadingPage {...loading} /> : <Page />}
    </div>
  );
}

function Page() {
  const { section, id } = useAddress();
  switch (section) {
    case "inbox":
      return id ? <OpenNews key={id} id={id} /> : <Inbox />;
    case "trash":
      return <Trash />;
    case "profile":
      return <Profile />;
    case "files":
      return id ? <FilePage key={id} id={id} /> : <FileList />;
    case "payments":
      if (id) break;
      return (
        <>
          <Forecast />
          <p className="mx-auto w-full max-w-5xl px-4 pt-4 text-sm">
            <a href="#/recurring-payments" className="underline">
              Recurring payments
            </a>
          </p>
          <RecordList type="payment" />
        </>
      );
  }
  const type = section && section in sections && sections[section as keyof typeof sections];
  if (!type || type === "task") return <TasksPage />;
  return id ? <RecordPage key={id} id={id} type={type} /> : <RecordList key={type} type={type} />;
}

function Header() {
  const route = useRoute();
  const { status, loading, pendingCount, presence, actors, uploadProblem } = useSync();
  const news = useInbox().items.length;
  const present = actors.filter(({ id }) => presence.some(({ actorId }) => actorId === id));
  return (
    <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
      <h1 className="font-semibold">unite</h1>
      <nav className="flex flex-wrap gap-1 text-sm">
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
        {loading && !loading.interrupted ? "Loading" : status === "online" ? "Online" : "Offline"}
        {pendingCount > 0 && `, ${pendingCount} to sync`}
      </p>
      <a
        href="#/inbox"
        aria-label={news ? `Inbox, ${news} new` : "Inbox"}
        className="flex h-8 items-center gap-1 rounded-full bg-muted px-2.5 text-sm"
      >
        <InboxIcon aria-hidden="true" className="size-4" />
        {news > 0 && news}
      </a>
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
