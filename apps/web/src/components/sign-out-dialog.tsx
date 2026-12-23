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
    ...(unsent.changes ? [count(unsent.changes, "change")] : []),
    ...(unsent.files ? [count(unsent.files, "file")] : []),
  ];
  return (
    <AlertDialog open={unsent !== undefined} onOpenChange={(open) => !open && !busy && cancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the copy of the workspace from this device. You need your passkey or
            password to sign in again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {lost && lost.length > 0 && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{lost.join(" and ")} would be lost</AlertTitle>
            <AlertDescription>They are only on this device so far.</AlertDescription>
          </Alert>
        )}
        {problem && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{problem}</AlertTitle>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void confirm()}>
            {busy && <Spinner data-icon="inline-start" />}
            Sign out and remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const count = (number: number, what: string) => `${number} ${what}${number === 1 ? "" : "s"}`;
