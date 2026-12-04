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
  const [msg, setMsg] = useState<string | null>(
    params.get("error") ? "Sign-in failed. Please try again." : null,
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
    if (error) {
      setBusy(false);
      return setMsg(`Sign-in failed: ${error.message}`);
    }

    if (isAdminLogin) {
      location.assign(next);
      return;
    }

    // First-time login: if not registered for an active event yet, go straight to /register for address setup.
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const body = await res.json();
        if (!body.participation) {
          location.assign("/register");
          return;
        }
      }
    } catch {
      // Fallback to `next`
    }

    location.assign(next === "/register" ? "/dashboard" : next);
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
        <p className="mt-1 text-xs text-snow/65">
          Sign in with the email and password provided by your organizer.
        </p>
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

      {msg && (
        <p role="status" className="text-sm text-gold">
          {msg}
        </p>
      )}

      {!isAdminLogin && (
        <p className="border-t border-gold/20 pt-3 text-center text-xs text-snow/55">
          Organizer?{" "}
          <Link href="/login?next=/admin" className="text-gold/85 underline hover:text-gold">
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
