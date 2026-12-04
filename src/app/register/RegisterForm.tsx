"use client";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

export interface Prefill { fullName?: string; phone?: string; country?: string; state?: string; city?: string; address?: string; postalCode?: string; giftPreferences?: string }
type Props = { eventId: string; eventName: string; email: string | null; registered: boolean; locked: boolean; prefill: Prefill };

const input = "w-full rounded border border-gold/40 bg-midnight px-3 py-2 text-snow outline-none focus:border-gold disabled:opacity-60";

export default function RegisterForm({ eventId, eventName, email, registered, locked, prefill }: Props) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(registered);

  if (!email) return <SignInGate eventId={eventId} />;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const body = { fullName: f.fullName, phone: f.phone, country: f.country, state: f.state, city: f.city, address: f.address, postalCode: f.postalCode, giftPreferences: f.giftPreferences };
    const res = done
      ? await fetch("/api/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      : await fetch("/api/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ eventId, ...body }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      const wasDone = done;
      setDone(true);
      setMsg({ ok: true, text: wasDone ? "Your details were updated." : "You're registered! 🎄 Redirecting to login..." });
      if (!wasDone) {
        setTimeout(() => { location.assign("/login?next=/dashboard"); }, 1200);
      }
    }
    else setMsg({ ok: false, text: data.error ?? "Something went wrong." });
  }

  const dis = locked && done;
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-snow/70">Signed in as <b>{email}</b></p>
      {dis && <p className="text-sm text-gold">Details are locked for {eventName}.</p>}
      <label className="block text-sm">Full name<input name="fullName" required className={input} disabled={dis} defaultValue={prefill.fullName} /></label>
      <label className="block text-sm">Phone number<input name="phone" required className={input} disabled={dis} defaultValue={prefill.phone} inputMode="tel" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Country<input name="country" required className={input} disabled={dis} defaultValue={prefill.country ?? "India"} /></label>
        <label className="block text-sm">State<input name="state" required className={input} disabled={dis} defaultValue={prefill.state} /></label>
        <label className="block text-sm">City<input name="city" required className={input} disabled={dis} defaultValue={prefill.city} /></label>
        <label className="block text-sm">PIN / postal code<input name="postalCode" required className={input} disabled={dis} defaultValue={prefill.postalCode} /></label>
      </div>
      <label className="block text-sm">Full delivery address<textarea name="address" required rows={3} className={input} disabled={dis} defaultValue={prefill.address} /></label>
      <label className="block text-sm">Gift preferences (optional)<textarea name="giftPreferences" rows={2} className={input} disabled={dis} defaultValue={prefill.giftPreferences} /></label>
      <button disabled={busy || dis} className="w-full rounded bg-xred py-2 font-medium disabled:opacity-60">{done ? "Update my details" : "Register"}</button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-gold" : "text-red-300"}`}>{msg.text}</p>}
      {done && (
        <div className="flex gap-3 pt-2 text-xs">
          <a href="/login" className="rounded border border-gold/50 px-3 py-1.5 text-gold hover:bg-gold hover:text-midnight">Go to Login</a>
          <a href="/dashboard" className="rounded bg-xgreen px-3 py-1.5 text-snow hover:opacity-90">Go to Dashboard</a>
        </div>
      )}
    </form>
  );
}

function SignInGate({ eventId }: { eventId: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /* TEMPORARY HOLD: Google OAuth (uncomment when ready to re-enable)
  async function google() {
    setErr(null);
    const { error } = await browserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(`/register?event=${eventId}`)}` },
    });
    if (error) setErr("Could not start Google sign-in.");
  }
  */

  async function createAndSignIn(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const cleanEmail = email.trim().toLowerCase();

    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      setBusy(false);
      return setErr(body.error ?? "Could not create account.");
    }

    const { error } = await browserClient().auth.signInWithPassword({ email: cleanEmail, password });
    setBusy(false);
    if (error) return setErr(error.message);
    location.assign(`/register?event=${encodeURIComponent(eventId)}`);
  }

  return (
    <div className="space-y-4">
      {/* TEMPORARY HOLD: Google OAuth button
      <button
        type="button"
        onClick={google}
        className="w-full rounded border border-gold/60 bg-white/5 py-2.5 text-sm font-medium text-snow transition hover:bg-gold hover:text-midnight"
      >
        Continue with Google
      </button>
      */}
      <form onSubmit={createAndSignIn} className="space-y-3">
        <p className="text-sm text-snow/80">
          First time here? Create your login email &amp; password to register.
        </p>
        <label className="block text-sm">
          Work email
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
          Create password (min 6 characters)
          <input
            className={input}
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>
        <button disabled={busy} className="w-full rounded bg-xred py-2.5 font-medium disabled:opacity-60">
          {busy ? "Creating account..." : "Continue to Registration"}
        </button>
        {err && <p className="text-sm text-red-300">{err}</p>}
      </form>
      <p className="text-xs text-snow/70">
        Already have an account?{" "}
        <a href={`/login?next=${encodeURIComponent(`/register?event=${eventId}`)}`} className="text-gold underline">
          Sign in with your password
        </a>
      </p>
    </div>
  );
}
