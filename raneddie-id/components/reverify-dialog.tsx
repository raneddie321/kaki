"use client";

import { useSession, useUser } from "@clerk/nextjs";
import { useState } from "react";
import { clerkError } from "@/lib/auth-helpers";

export type ReverifyRequest = { complete: () => void; cancel: () => void };

/**
 * RanEddie-styled replacement for Clerk's "Verification required" modal.
 * Shown when Clerk asks for a fresh check before a sensitive change.
 */
export function ReverifyDialog({ request, onClose }: { request: ReverifyRequest | null; onClose: () => void }) {
  const { session } = useSession();
  const { user } = useUser();
  const [mode, setMode] = useState<"password" | "code">(user?.passwordEnabled === false ? "code" : "password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!request || !session) return null;

  const reset = () => { setPassword(""); setCode(""); setCodeSent(false); setError(null); setBusy(false); };
  const close = () => { request.cancel(); reset(); onClose(); };
  const done = () => { request.complete(); reset(); onClose(); };

  async function run(step: () => Promise<{ status: string } | undefined>) {
    setBusy(true);
    setError(null);
    try {
      const res = await step();
      if (res?.status === "complete") return done();
      if (res?.status === "needs_second_factor") setError("This change needs a second check. Please sign in again and retry.");
    } catch (cause) {
      setError(clerkError(cause).message);
    } finally {
      setBusy(false);
    }
  }

  const emailId = user?.primaryEmailAddressId ?? undefined;
  const sendCode = () =>
    run(async () => {
      await session.startVerification({ level: "first_factor" });
      if (!emailId) throw new Error("No email address on this account.");
      await session.prepareFirstFactorVerification({ strategy: "email_code", emailAddressId: emailId });
      setCodeSent(true);
      return undefined;
    });

  return (
    <div className="account-reverify-backdrop" role="dialog" aria-modal="true" aria-labelledby="reverify-title" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="account-panel account-reverify">
        <button type="button" className="account-reverify-close" aria-label="Close" onClick={close}>×</button>
        <span className="account-overline">SECURITY CHECK</span>
        <h3 id="reverify-title">Confirm it&apos;s you</h3>
        <p className="account-muted-paragraph">
          {mode === "password" ? "Enter your current password to continue." : `We'll send a 6-digit code to ${user?.primaryEmailAddress?.emailAddress ?? "your email"}.`}
        </p>
        {mode === "password" ? (
          <form className="account-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await session.startVerification({ level: "first_factor" }); return session.attemptFirstFactorVerification({ strategy: "password", password }); }); }}>
            <label className="account-form-full">Password<input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
            {error && <p className="account-reverify-error">{error}</p>}
            <div className="account-form-actions">
              <button className="account-primary-btn" disabled={busy || !password}>{busy ? "Checking…" : "Continue"}</button>
              <button type="button" className="account-secondary-btn" onClick={() => { setMode("code"); setError(null); }}>Use an email code instead</button>
            </div>
          </form>
        ) : !codeSent ? (
          <div className="account-form">
            {error && <p className="account-reverify-error">{error}</p>}
            <div className="account-form-actions">
              <button type="button" className="account-primary-btn" disabled={busy} onClick={sendCode}>{busy ? "Sending…" : "Send code"}</button>
              {user?.passwordEnabled !== false && <button type="button" className="account-secondary-btn" onClick={() => { setMode("password"); setError(null); }}>Use my password</button>}
            </div>
          </div>
        ) : (
          <form className="account-form" onSubmit={(e) => { e.preventDefault(); run(() => session.attemptFirstFactorVerification({ strategy: "email_code", code })); }}>
            <label className="account-form-full">Code from your email<input inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required /></label>
            {error && <p className="account-reverify-error">{error}</p>}
            <div className="account-form-actions">
              <button className="account-primary-btn" disabled={busy || code.length < 6}>{busy ? "Checking…" : "Continue"}</button>
              <button type="button" className="account-secondary-btn" disabled={busy} onClick={sendCode}>Send a new code</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
