import { TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";
import type { useSignOut } from "@/hooks/use-sign-out";
import { n, t } from "@/lib/i18n";

export { useSignOut } from "@/hooks/use-sign-out";

/** Asks before the copy on this device goes, and says what would be lost with it. */
export function SignOutDialog({
  unsent,
  problem,
  busy,
  cancel,
  confirm,
}: ReturnType<typeof useSignOut>) {
  const lost = unsent && [
    ...(unsent.changes ? [n(unsent.changes, "{n} change", "{n} changes")] : []),
    ...(unsent.files ? [n(unsent.files, "{n} file", "{n} files")] : []),
  ];
  return (
    <AlertDialog open={unsent !== undefined} onOpenChange={(open) => !open && !busy && cancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Sign out?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "This removes the copy of the workspace from this device. You can sign in again with Google.",
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {lost && lost.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>
              {t("{things} would be lost", { things: lost.join(t(" and ")) })}
            </AlertTitle>
            <AlertDescription>{t("They are only on this device so far.")}</AlertDescription>
          </Alert>
        )}
        {problem && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{problem}</AlertTitle>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void confirm()}>
            {busy && <Spinner data-icon="inline-start" />}
            {t("Sign out and remove")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
