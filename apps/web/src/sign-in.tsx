import type { Actor } from "@unite/contracts";
import { type FormEvent, useState } from "react";
import { signIn } from "./session";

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
        <label className="grid gap-1 text-sm">
          Access token
          <input name="token" type="password" required className="field" />
        </label>
        {error && (
          <p role="alert" className="text-red-700 text-sm">
            {error}
          </p>
        )}
        <button type="submit" className="button">
          Sign in
        </button>
      </form>
    </main>
  );
}
