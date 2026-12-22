import { CloudOffIcon } from "lucide-react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

interface LoadingPageProps {
  received: number;
  interrupted: boolean;
}

/** Instead of the app, as long as this device does not have the workspace yet. */
export function LoadingPage({ received, interrupted }: LoadingPageProps) {
  return (
    <main className="flex min-h-svh">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            {interrupted ? <CloudOffIcon /> : <Spinner aria-hidden="true" />}
          </EmptyMedia>
          <EmptyTitle role="status">
            {interrupted ? "The server cannot be reached" : "Loading your workspace"}
          </EmptyTitle>
          <EmptyDescription>
            {interrupted
              ? "Loading continues by itself as soon as there is a connection."
              : "This is only needed the first time on this device."}
          </EmptyDescription>
        </EmptyHeader>
        {received > 0 && (
          // Not read out: it changes too often.
          <EmptyContent aria-hidden="true" className="text-muted-foreground tabular-nums">
            {received.toLocaleString("en")} entries so far
          </EmptyContent>
        )}
      </Empty>
    </main>
  );
}
