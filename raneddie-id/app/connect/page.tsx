"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { Alert, AuthShell, Button, CheckIcon, Heading, LinkButton, ShieldIcon, Spinner } from "@/components/ui";

/** The games we can connect, and the link that sends the player back into each one. */
/**
 * returnUrl: phone apps come back through their own link (snakebrawl://…).
 * loopback: desktop games run a tiny server on this computer and pass its port; the player comes back to
 * http://127.0.0.1:<port>/callback, which only that game on this computer can receive.
 */
const GAMES: Record<string, { name: string; returnUrl?: string; loopback?: true; app?: true }> = {
  snakebrawl: { name: "Snake Brawl", returnUrl: "snakebrawl://raneddie" },
  fizzapp: { name: "Fizz App", returnUrl: "fizzapp://raneddie" },
  floppy: { name: "Floppy", loopback: true },
  // app: not a game, so the page talks about signing in rather than saving progress
  authenticator: { name: "RanEddie Authentication", returnUrl: "raneddieauth://raneddie", app: true },
};

/**
 * Opened by a game ("Connect RanEddie ID"). The player signs in or creates an account, approves,
 * and is sent back to the game with a one-time link code. The game trades that code, together with
 * a secret only it knows (PKCE verifier), for its game token.
 */
function Connect() {
  const params = useSearchParams();
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returnLink, setReturnLink] = useState<string | null>(null);

  const game = GAMES[params.get("game") ?? ""];
  const state = params.get("state") ?? "";
  const challenge = params.get("ch") ?? "";
  const portText = params.get("port") ?? "";
  const port = /^\d{4,5}$/.test(portText) ? Number(portText) : 0;
  const returnUrl = game?.loopback ? (port >= 1024 && port <= 65535 ? `http://127.0.0.1:${port}/callback` : "") : game?.returnUrl ?? "";
  const valid = !!game && !!returnUrl && /^[A-Za-z0-9_-]{8,64}$/.test(state) && /^[A-Za-z0-9_-]{43,128}$/.test(challenge);
  const here = `/connect?${params.toString()}`;
  // Apps (not games) come straight back after sign-in or sign-up: the sign-in links add auto=1.
  const autoReturn = !!game?.app && params.get("auto") === "1";
  const autoStarted = useRef(false);

  async function approve() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/game/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, app: params.get("game") }),
      });
      const data = (await res.json()) as { code?: string };
      if (!res.ok || !data.code) throw new Error();
      const link = `${returnUrl}?state=${encodeURIComponent(state)}&code=${encodeURIComponent(data.code)}`;
      setReturnLink(link);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- an app link, not a page here
      window.location.href = link;
    } catch {
      setError("Something went wrong. Please try again.");
    }
    setBusy(false);
  }

  useEffect(() => {
    if (valid && autoReturn && isLoaded && isSignedIn && !autoStarted.current) {
      autoStarted.current = true;
      void approve();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid, autoReturn, isLoaded, isSignedIn]);

  if (!valid) {
    return (
      <AuthShell>
        <Heading title="Open this from the game" subtitle="To connect a game, tap “Connect RanEddie ID” inside the game." />
        <LinkButton href="/" variant="ghost">
          Go to RanEddie ID
        </LinkButton>
      </AuthShell>
    );
  }

  if (!isLoaded) {
    return (
      <AuthShell>
        <div className="flex justify-center py-16 text-brand-500">
          <Spinner className="h-8 w-8" />
        </div>
      </AuthShell>
    );
  }

  if (returnLink) {
    return (
      <AuthShell>
        <div className="rid-step text-center">
          <div className="rid-pop mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-emerald-500 text-white">
            <CheckIcon className="h-8 w-8" />
          </div>
          <Heading
            title={game.app ? "You're signed in!" : "Connected!"}
            subtitle={game.app ? `Go back to ${game.name}. If it didn't open by itself, tap the button.` : `Go back to ${game.name} to finish. Your progress will be saved to your RanEddie ID.`}
          />
          <a
            href={returnLink}
            className="rid-btn-primary inline-flex h-12 w-full items-center justify-center rounded-xl text-[15px] font-semibold text-white"
          >
            Return to {game.name}
          </a>
        </div>
      </AuthShell>
    );
  }

  const redirect = encodeURIComponent(game.app ? `${here}&auto=1` : here);
  return (
    <AuthShell>
      <div className="rid-step">
        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-brand-50 to-cyan-50 p-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm">
            <ShieldIcon className="h-7 w-7" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">{game.app ? "Sign in to an app" : "Connect a game"}</p>
            <p className="font-display text-lg font-bold text-ink">{game.name}</p>
          </div>
        </div>

        {!isSignedIn ? (
          <>
            <Heading
              title={game.app ? `Sign in to ${game.name}` : "Save your progress"}
              subtitle={game.app ? `Use your RanEddie ID. You'll go straight back to ${game.name}.` : `Sign in or create a RanEddie ID to keep your ${game.name} progress safe and play on any device.`}
            />
            <div className="space-y-3">
              <LinkButton href={`/sign-up?redirect_url=${redirect}`}>Create a RanEddie ID</LinkButton>
              <LinkButton href={`/sign-in?redirect_url=${redirect}`} variant="ghost">
                I already have one — sign in
              </LinkButton>
            </div>
          </>
        ) : (
          <>
            <Heading
              title={game.app ? `Sign in to ${game.name}?` : `Connect ${game.name}?`}
              subtitle={game.app ? `${game.name} will use this RanEddie ID.` : `${game.name} will save your progress to this RanEddie ID, so you can continue on any device.`}
            />
            {error && <Alert>{error}</Alert>}
            <div className="mb-5 flex items-center gap-3 rounded-xl border border-line bg-field px-4 py-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-cyan-brand font-bold uppercase text-white">
                {(user.username ?? "?").slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{user.username}</p>
                <p className="truncate text-sm text-muted">{user.primaryEmailAddress?.emailAddress}</p>
              </div>
            </div>
            <Button type="button" loading={busy || (autoReturn && !error)} onClick={approve}>
              {game.app ? "Continue" : "Connect"}
            </Button>
            <button
              type="button"
              onClick={() => signOut({ redirectUrl: here })}
              className="mt-4 w-full text-center text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              Not you? Use another account
            </button>
          </>
        )}
      </div>
    </AuthShell>
  );
}

export default function ConnectPage() {
  return (
    <Suspense>
      <Connect />
    </Suspense>
  );
}
