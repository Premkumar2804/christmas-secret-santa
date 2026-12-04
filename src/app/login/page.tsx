"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { safeNext } from "@/lib/safe-redirect";

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"), "/dashboard");
  const isAdminLogin = next.startsWith("/admin");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"password" | "otp_email" | "otp_code">("password");
  const [msg, setMsg] = useState<string | null>(
    params.get("error") ? "That sign-in link is invalid or expired. Request a new one." : null,
  );
  const [busy, setBusy] = useState(false);

  async function signInPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await browserClient().auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (error) return setMsg(`Sign-in failed: ${error.message}`);
    location.assign(next);
  }

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await browserClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) return setMsg(`Could not send email: ${error.message}`);
    setMode("otp_code");
    setMsg("Check your inbox: click the link, or type the 6-digit code below.");
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await browserClient().auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    setBusy(false);
    if (error) return setMsg(`Invalid code: ${error.message}`);
    location.assign(next);
  }

  /* TEMPORARY HOLD: Google OAuth (uncomment when ready to re-enable)
  async function signInWithGoogle() {
    setBusy(true);
    setMsg(null);
    const { error } = await browserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setBusy(false);
      setMsg(`Google sign-in failed: ${error.message}`);
    }
  }
  */

  const input = "w-full rounded border border-gold/40 bg-midnight px-3 py-2 text-snow outline-none focus:border-gold";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold/80">
          {isAdminLogin ? "Organizer Portal" : "Christmas Secret Santa"}
        </p>
        <h1 className="mt-1 font-display text-3xl text-gold">
          {isAdminLogin ? "Admin Login" : "Participant Login"}
        </h1>
      </div>

      {/* TEMPORARY HOLD: Google OAuth button
      <button
        type="button"
        disabled={busy}
        onClick={signInWithGoogle}
        className="w-full rounded border border-gold/60 bg-white/5 py-2.5 text-sm font-medium text-snow transition hover:bg-gold hover:text-midnight disabled:opacity-60"
      >
        Continue with Google
      </button>
      */}

      {mode === "password" && (
        <form onSubmit={signInPassword} className="space-y-3">
          <label className="block text-sm">
            Email address
            <input
              className={input}
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </label>
          <label className="block text-sm">
            Password
            <input
              className={input}
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>
          <button disabled={busy} className="w-full rounded bg-xred py-2.5 font-medium disabled:opacity-60">
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>
      )}

      {mode === "otp_email" && (
        <form onSubmit={sendLink} className="space-y-3">
          <label className="block text-sm">
            Work email
            <input
              className={input}
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button disabled={busy} className="w-full rounded bg-xred py-2.5 font-medium disabled:opacity-60">
            Email me a sign-in link
          </button>
        </form>
      )}

      {mode === "otp_code" && (
        <form onSubmit={verifyOtp} className="space-y-3">
          <label className="block text-sm">
            6-digit code
            <input
              className={input}
              inputMode="numeric"
              pattern="[0-9]{6,8}"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button disabled={busy} className="w-full rounded bg-xred py-2.5 font-medium disabled:opacity-60">
            Sign in
          </button>
        </form>
      )}

      {msg && (
        <p role="status" className="text-sm text-gold">
          {msg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gold/20 pt-3 text-xs text-snow/70">
        {mode === "password" ? (
          <button type="button" onClick={() => { setMode("otp_email"); setMsg(null); }} className="underline hover:text-gold">
            Use email magic link instead
          </button>
        ) : (
          <button type="button" onClick={() => { setMode("password"); setMsg(null); }} className="underline hover:text-gold">
            Sign in with password
          </button>
        )}
        <Link href="/register" className="text-gold underline">
          First time? Register here
        </Link>
      </div>

      {!isAdminLogin && (
        <p className="text-center text-xs text-snow/50">
          Organizer?{" "}
          <Link href="/login?next=/admin" className="text-gold/80 underline hover:text-gold">
            Go to Admin Login
          </Link>
        </p>
      )}
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
