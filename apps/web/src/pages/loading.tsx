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
import { locale, t } from "@/lib/i18n";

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
            {interrupted ? t("The server cannot be reached") : t("Loading your workspace")}
          </EmptyTitle>
          <EmptyDescription>
            {interrupted
              ? t("Loading continues by itself as soon as there is a connection.")
              : t("This is only needed the first time on this device.")}
          </EmptyDescription>
        </EmptyHeader>
        {received > 0 && (
          // Not read out: it changes too often.
          <EmptyContent aria-hidden="true" className="text-muted-foreground tabular-nums">
            {t("{n} entries so far", { n: received.toLocaleString(locale) })}
          </EmptyContent>
        )}
      </Empty>
    </main>
  );
}
