import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSignOut } from "./use-sign-out";

export function SignOut() {
  const { unsent, problem, busy, ask, cancel, confirm } = useSignOut();
  const lost = unsent && [
    ...(unsent.changes ? [count(unsent.changes, "change")] : []),
    ...(unsent.files ? [count(unsent.files, "file")] : []),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>This device</CardTitle>
        <CardDescription>
          The workspace is stored on this device, so that it also works without a connection.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p>Sign out on devices that others use as well. That removes the copy.</p>
      </CardContent>
      <CardFooter>
        <Button variant="outline" onClick={() => void ask()}>
          Sign out
        </Button>
      </CardFooter>
      <Dialog open={unsent !== undefined} onOpenChange={(open) => !open && !busy && cancel()}>
        <DialogContent>
          <DialogTitle>Sign out?</DialogTitle>
          <DialogDescription>
            This removes the copy of the workspace from this device. You need your passkey or
            password to sign in again.
          </DialogDescription>
          {lost && lost.length > 0 && (
            <p role="alert" className="text-destructive text-sm">
              Only on this device, and lost if you go on: {lost.join(" and ")}.
            </p>
          )}
          {problem && (
            <p role="alert" className="text-destructive text-sm">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={cancel}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void confirm()}>
              Sign out and remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const count = (number: number, what: string) => `${number} ${what}${number === 1 ? "" : "s"}`;
