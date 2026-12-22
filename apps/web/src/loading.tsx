import { LoaderCircleIcon } from "lucide-react";

interface Props {
  received: number;
  interrupted: boolean;
}

/** Instead of a page, as long as this device does not have the workspace yet. */
export function LoadingPage({ received, interrupted }: Props) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      {!interrupted && <Spinner className="size-6" />}
      <p role="status">
        {interrupted ? "The server cannot be reached." : "Loading your workspace"}
      </p>
      <p className="text-muted-foreground text-sm">
        {interrupted
          ? "Loading continues by itself as soon as there is a connection."
          : "This is only needed the first time on this device."}
      </p>
      <Received count={received} />
    </main>
  );
}

/** Above a page that stays usable while everything is loaded anew. */
export function LoadingNote({ received, interrupted }: Props) {
  return (
    <div className="flex items-center gap-2 border-b bg-muted px-4 py-2 text-sm">
      {!interrupted && <Spinner className="size-4" />}
      <p role="status">
        {interrupted
          ? "Not everything is here yet. Loading continues as soon as there is a connection."
          : "Loading everything anew. Some things may be missing for a moment."}
      </p>
      <Received count={received} />
    </div>
  );
}

const Spinner = ({ className }: { className: string }) => (
  <LoaderCircleIcon
    aria-hidden="true"
    className={`${className} animate-spin text-muted-foreground motion-reduce:animate-none`}
  />
);

/** Not read out: it changes too often. */
const Received = ({ count }: { count: number }) =>
  count > 0 && (
    <p aria-hidden="true" className="text-muted-foreground text-sm tabular-nums">
      {count.toLocaleString("en")} entries so far
    </p>
  );
