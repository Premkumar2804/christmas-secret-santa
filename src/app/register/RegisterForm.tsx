"use client";
import { useState } from "react";

export interface Prefill {
  fullName?: string;
  phone?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  postalCode?: string;
  giftPreferences?: string;
}

type Props = {
  eventId: string;
  eventName: string;
  email: string | null;
  registered: boolean;
  locked: boolean;
  prefill: Prefill;
};

const input =
  "w-full rounded border border-gold/40 bg-midnight px-3 py-2 text-snow outline-none focus:border-gold disabled:opacity-60";

export default function RegisterForm({ eventId, eventName, email, registered, locked, prefill }: Props) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(registered);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const body = {
      fullName: f.fullName,
      phone: f.phone,
      country: f.country,
      state: f.state,
      city: f.city,
      address: f.address,
      postalCode: f.postalCode,
      giftPreferences: f.giftPreferences,
    };
    const res = done
      ? await fetch("/api/profile", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      : await fetch("/api/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventId, ...body }),
        });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      const wasDone = done;
      setDone(true);
      setMsg({
        ok: true,
        text: wasDone ? "Your details were updated." : "You're registered! 🎄 Opening your dashboard...",
      });
      if (!wasDone) {
        setTimeout(() => {
          location.assign("/dashboard");
        }, 1000);
      }
    } else {
      setMsg({ ok: false, text: data.error ?? "Something went wrong." });
    }
  }

  const dis = locked && done;
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-snow/70">
        Signed in as <b>{email}</b>
      </p>
      {dis && <p className="text-sm text-gold">Details are locked for {eventName}.</p>}
      <label className="block text-sm">
        Full name
        <input name="fullName" required className={input} disabled={dis} defaultValue={prefill.fullName} />
      </label>
      <label className="block text-sm">
        Phone number
        <input name="phone" required className={input} disabled={dis} defaultValue={prefill.phone} inputMode="tel" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          Country
          <input name="country" required className={input} disabled={dis} defaultValue={prefill.country ?? "India"} />
        </label>
        <label className="block text-sm">
          State
          <input name="state" required className={input} disabled={dis} defaultValue={prefill.state} />
        </label>
        <label className="block text-sm">
          City
          <input name="city" required className={input} disabled={dis} defaultValue={prefill.city} />
        </label>
        <label className="block text-sm">
          PIN / postal code
          <input name="postalCode" required className={input} disabled={dis} defaultValue={prefill.postalCode} />
        </label>
      </div>
      <label className="block text-sm">
        Full delivery address
        <textarea name="address" required rows={3} className={input} disabled={dis} defaultValue={prefill.address} />
      </label>
      <label className="block text-sm">
        Gift preferences (optional)
        <textarea name="giftPreferences" rows={2} className={input} disabled={dis} defaultValue={prefill.giftPreferences} />
      </label>
      <button disabled={busy || dis} className="w-full rounded bg-xred py-2 font-medium disabled:opacity-60">
        {done ? "Update my details" : "Complete Registration"}
      </button>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-gold" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
      {done && (
        <div className="flex gap-3 pt-2 text-xs">
          <a href="/dashboard" className="rounded bg-xgreen px-3 py-1.5 text-snow hover:opacity-90">
            Go to Dashboard
          </a>
        </div>
      )}
    </form>
  );
}
