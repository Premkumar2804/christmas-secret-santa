"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { safeNext } from "@/lib/safe-redirect";

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"), "/dashboard");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [msg, setMsg] = useState<string | null>(params.get("error") ? "That sign-in link is invalid or expired. Request a new one." : null);
  const [busy, setBusy] = useState(false);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await browserClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) return setMsg("Could not send the email. Check the address and try again.");
    setStage("code"); setMsg("Check your inbox: click the link, or type the 6-digit code below.");
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await browserClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) return setMsg("That code is not valid. Try again or request a new one.");
    location.assign(next);
  }

  async function signInWithGoogle() {
    setBusy(true); setMsg(null);
    const { error } = await browserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) { setBusy(false); setMsg("Could not start Google sign-in."); }
  }

  const input = "w-full rounded border border-gold/40 bg-midnight px-3 py-2 text-snow outline-none focus:border-gold";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="font-display text-3xl text-gold">Participant Login</h1>
      <button
        type="button"
        disabled={busy}
        onClick={signInWithGoogle}
        className="w-full rounded border border-gold/60 bg-white/5 py-2.5 text-sm font-medium text-snow transition hover:bg-gold hover:text-midnight disabled:opacity-60"
      >
        Continue with Google
      </button>
      <div className="flex items-center gap-3 text-xs text-snow/45">
        <span className="h-px flex-1 bg-gold/25" />
        OR
        <span className="h-px flex-1 bg-gold/25" />
      </div>
      {stage === "email" ? (
        <form onSubmit={sendLink} className="space-y-3">
          <label className="block text-sm">Work email
            <input className={input} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button disabled={busy} className="w-full rounded bg-xred py-2 font-medium disabled:opacity-60">Email me a sign-in link</button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <label className="block text-sm">6-digit code
            <input className={input} inputMode="numeric" pattern="[0-9]{6,8}" required value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button disabled={busy} className="w-full rounded bg-xred py-2 font-medium disabled:opacity-60">Sign in</button>
        </form>
      )}
      {msg && <p role="status" className="text-sm text-gold">{msg}</p>}
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
