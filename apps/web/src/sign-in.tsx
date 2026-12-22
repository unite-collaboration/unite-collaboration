import type { Actor } from "@unite/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, wasErased } from "./session";

export function SignIn({ onSignIn }: { onSignIn: (actor: Actor) => void }) {
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = String(new FormData(event.currentTarget).get("token")).trim();
    try {
      onSignIn(await signIn(token));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    }
  }

  return (
    <main className="grid min-h-dvh place-content-center p-6">
      <form onSubmit={submit} className="grid w-80 gap-3">
        <h1 className="font-semibold text-xl">Sign in to unite</h1>
        {wasErased() && (
          <p role="status" className="text-muted-foreground text-sm">
            You are signed out, and the copy of the workspace on this device was removed.
          </p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="token">Access token</Label>
          <Input id="token" name="token" type="password" required />
        </div>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button type="submit">Sign in</Button>
      </form>
    </main>
  );
}
