"use client";
import { useCallback, useEffect, useState } from "react";
import { utcToZonedLocal } from "@/lib/time";

type Ev = {
  id: string;
  name: string;
  description?: string | null;
  celebration_date: string;
  timezone: string;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  selection_opens_at?: string | null;
  selection_closes_at?: string | null;
  profile_lock_at?: string | null;
  registration_open: boolean;
  selection_open: boolean;
  finalized_at: string | null;
  participants: number;
  selections: number;
};
type Part = { id: string; name: string; email: string; city: string; state: string; status: string };
type ImportErr = { row: number; message: string };

const box = "rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900";
const btn = "rounded bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50";
const btn2 = "rounded border border-gray-400 px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-100 disabled:opacity-50";

async function api(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export default function AdminEvents({ canCreate, appUrl }: { canCreate: boolean; appUrl: string }) {
  const [events, setEvents] = useState<Ev[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api("/api/admin/events"); if (r.ok) setEvents(r.data.events); }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="min-h-screen bg-gray-50 p-6 text-gray-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Events</h1>
          <a href="/admin" className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-100">
            ← Admin Dashboard
          </a>
        </div>
        {note && <p role="status" className="rounded bg-amber-100 px-3 py-2 text-sm">{note}</p>}
        {canCreate && <CreateEvent onDone={(m) => { setNote(m); load(); }} />}
        {events.length === 0 && <p className="text-sm text-gray-600">No events yet.</p>}
        {events.map((e) => <EventCard key={e.id} ev={e} appUrl={appUrl} reload={load} say={setNote} />)}
      </div>
    </div>
  );
}

function CreateEvent({ onDone }: { onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault(); setBusy(true);
    const f = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>;
    const body = {
      name: f.name, description: f.description, celebrationDate: f.celebrationDate, timezone: f.timezone || "Asia/Kolkata",
      registrationOpensAt: f.regOpen, registrationClosesAt: f.regClose, selectionOpensAt: f.selOpen, selectionClosesAt: f.selClose, profileLockAt: f.lock,
      nameReveal: { mode: f.nameMode, at: f.nameAt }, addressReveal: { mode: f.addrMode, at: f.addrAt }, phoneReveal: { mode: f.phoneMode, at: f.phoneAt },
    };
    const r = await api("/api/admin/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) { onDone("Event created."); (ev.target as HTMLFormElement).reset(); } else onDone(r.data.error ?? "Could not create the event.");
  }
  const dt = (name: string, label: string) => (<label className="block text-xs">{label}<input name={name} type="datetime-local" className={`${box} w-full`} /></label>);
  const mode = (name: string, label: string) => (
    <label className="block text-xs">{label} mode
      <select name={name} className={`${box} w-full`} defaultValue="auto"><option value="auto">Automatic</option><option value="manual">Manual</option><option value="disabled">Disabled</option></select>
    </label>);
  return (
    <details className="rounded border border-gray-300 bg-white p-4">
      <summary className="cursor-pointer font-medium">Create event</summary>
      <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="block text-xs md:col-span-2">Event name<input name="name" required minLength={3} className={`${box} w-full`} /></label>
        <label className="block text-xs">Christmas date<input name="celebrationDate" type="date" required className={`${box} w-full`} /></label>
        <label className="block text-xs md:col-span-3">Description<textarea name="description" rows={2} className={`${box} w-full`} /></label>
        <label className="block text-xs">Timezone<input name="timezone" defaultValue="Asia/Kolkata" className={`${box} w-full`} /></label>
        <p className="self-end text-xs text-gray-500 md:col-span-2">All times below are entered in the event timezone and stored as UTC.</p>
        {dt("regOpen", "Registration opens")}{dt("regClose", "Registration closes")}{dt("lock", "Profile edits lock at")}
        {dt("selOpen", "Selection opens")}{dt("selClose", "Selection closes")}<span />
        {mode("nameMode", "Name reveal")}{dt("nameAt", "Name reveal at")}<span />
        {mode("addrMode", "Address reveal")}{dt("addrAt", "Address reveal at")}<span />
        {mode("phoneMode", "Phone reveal")}{dt("phoneAt", "Phone reveal at")}<span />
        <div className="md:col-span-3"><button disabled={busy} className={btn}>Create event</button></div>
      </form>
    </details>
  );
}

function EventCard({ ev, appUrl, reload, say }: { ev: Ev; appUrl: string; reload: () => void; say: (m: string) => void }) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [preview, setPreview] = useState<{ valid: number; errors: ImportErr[] } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const link = `${appUrl}/register?event=${ev.id}`;

  const act = async (fn: () => Promise<{ ok: boolean; data: any }>, okMsg: string) => {
    setBusy(true); const r = await fn(); setBusy(false);
    say(r.ok ? okMsg : r.data.error ?? "Failed."); reload(); if (parts) loadParts();
  };
  const patch = (action: string, value?: boolean) => api(`/api/admin/events/${ev.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(value === undefined ? { action } : { action, value }) });
  async function saveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    await act(
      () =>
        api(`/api/admin/events/${ev.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "update_event",
            name: f.name,
            description: f.description,
            celebrationDate: f.celebrationDate,
            timezone: f.timezone || "Asia/Kolkata",
            registrationOpensAt: f.regOpen,
            registrationClosesAt: f.regClose,
            selectionOpensAt: f.selOpen,
            selectionClosesAt: f.selClose,
            profileLockAt: f.lock,
          }),
        }),
      "Event updated.",
    );
  }
  const toLocal = (iso?: string | null) => (iso ? utcToZonedLocal(iso, ev.timezone) : "");
  async function loadParts() { const r = await api(`/api/admin/events/${ev.id}/participants`); if (r.ok) setParts(r.data.participants); }
  async function upload(dry: boolean) {
    if (!file) return; setBusy(true);
    const fd = new FormData(); fd.append("file", file);
    const r = await api(`/api/admin/events/${ev.id}/import${dry ? "?dryRun=1" : ""}`, { method: "POST", body: fd });
    setBusy(false);
    if (!r.ok) return say(r.data.error ?? "Import failed.");
    if (dry) setPreview({ valid: r.data.valid, errors: r.data.errors });
    else { setPreview(null); setFile(null); say(`Imported ${r.data.imported}; ${r.data.duplicates.length} already registered; ${r.data.errors.length} problems.`); reload(); loadParts(); }
  }

  return (
    <section className="space-y-3 rounded border border-gray-300 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{ev.name}</h2>
        <span className="text-sm text-gray-600">{ev.celebration_date} · {ev.timezone}</span>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <div><dt className="text-gray-500">Participants</dt><dd className="text-xl font-semibold">{ev.participants}</dd></div>
        <div><dt className="text-gray-500">Gifts chosen</dt><dd className="text-xl font-semibold">{ev.selections}</dd></div>
        <div><dt className="text-gray-500">Registration</dt><dd>{ev.registration_open ? "Open" : "Closed"}</dd></div>
        <div><dt className="text-gray-500">Selection</dt><dd>{ev.finalized_at ? (ev.selection_open ? "Open" : "Closed") : "Not finalized"}</dd></div>
      </dl>
      <p className="break-all text-xs text-gray-600">Registration link: <code>{link}</code></p>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy || !!ev.finalized_at} className={btn2} onClick={() => act(() => patch("set_registration_open", !ev.registration_open), ev.registration_open ? "Registration closed." : "Registration opened.")}>
          {ev.registration_open ? "Close registration" : "Open registration"}</button>
        {ev.finalized_at && ev.selections === 0 && (
          <button disabled={busy} className={btn2} onClick={() => confirm("Re-open registration? Existing gift boxes will be cleared until you finalize again.") && act(() => patch("reopen_registration"), "Registration re-opened.")}>
            Re-open registration
          </button>
        )}
        <button disabled={busy || !!ev.finalized_at || ev.registration_open || ev.participants < 2} className={btn}
          onClick={() => confirm(`Finalize with ${ev.participants} participants? This generates ${ev.participants} gift boxes and cannot be undone.`) && act(() => api(`/api/admin/events/${ev.id}/finalize`, { method: "POST" }), "Event finalized. Gift boxes generated.")}>
          Finalize &amp; generate gifts</button>
        <button disabled={busy || !ev.finalized_at} className={btn2} onClick={() => act(() => patch("set_selection_open", !ev.selection_open), ev.selection_open ? "Selection closed." : "Selection opened.")}>
          {ev.selection_open ? "Close selection" : "Open selection"}</button>
        <button className={btn2} onClick={loadParts}>Show participants</button>
      </div>
      {ev.finalized_at && ev.selections > 0 && (
        <p className="text-xs text-amber-700">
          Registration is locked because {ev.selections} gift(s) have already been chosen. To re-open registration, reset those selections on{" "}
          <a href="/admin/gifts" className="underline font-medium">Gifts &amp; Delivery</a> first.
        </p>
      )}

      <details className="rounded border border-gray-200 bg-gray-50 p-3">
        <summary className="cursor-pointer text-sm font-medium">Edit event details &amp; dates</summary>
        <form onSubmit={saveEdit} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="block text-xs md:col-span-2">Event name<input name="name" required minLength={3} defaultValue={ev.name} className={`${box} w-full`} /></label>
          <label className="block text-xs">Christmas date<input name="celebrationDate" type="date" required defaultValue={ev.celebration_date} className={`${box} w-full`} /></label>
          <label className="block text-xs md:col-span-3">Description<textarea name="description" rows={2} defaultValue={ev.description ?? ""} className={`${box} w-full`} /></label>
          <label className="block text-xs">Timezone<input name="timezone" defaultValue={ev.timezone} className={`${box} w-full`} /></label>
          <label className="block text-xs">Registration opens<input name="regOpen" type="datetime-local" defaultValue={toLocal(ev.registration_opens_at)} className={`${box} w-full`} /></label>
          <label className="block text-xs">Registration closes<input name="regClose" type="datetime-local" defaultValue={toLocal(ev.registration_closes_at)} className={`${box} w-full`} /></label>
          <label className="block text-xs">Profile edits lock at<input name="lock" type="datetime-local" defaultValue={toLocal(ev.profile_lock_at)} className={`${box} w-full`} /></label>
          <label className="block text-xs">Selection opens<input name="selOpen" type="datetime-local" defaultValue={toLocal(ev.selection_opens_at)} className={`${box} w-full`} /></label>
          <label className="block text-xs">Selection closes<input name="selClose" type="datetime-local" defaultValue={toLocal(ev.selection_closes_at)} className={`${box} w-full`} /></label>
          <div className="md:col-span-3"><button disabled={busy} className={btn}>Save changes</button></div>
        </form>
      </details>

      {!ev.finalized_at && (
        <div className="space-y-2 rounded bg-gray-50 p-3">
          <p className="text-sm font-medium">Import participants from Excel</p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} className="text-sm" />
            <button disabled={!file || busy} className={btn2} onClick={() => upload(true)}>Validate</button>
            <button disabled={!file || busy || !preview || preview.valid === 0} className={btn} onClick={() => upload(false)}>Import {preview ? preview.valid : ""} valid rows</button>
            <a className="text-sm underline" href="/api/admin/template">Download template</a>
          </div>
          {preview && (
            <div className="text-sm">
              <p>{preview.valid} valid row(s), {preview.errors.length} problem(s).</p>
              {preview.errors.length > 0 && <ul className="list-disc pl-5 text-red-700">{preview.errors.slice(0, 20).map((x, i) => <li key={i}>Row {x.row}: {x.message}</li>)}</ul>}
            </div>
          )}
        </div>
      )}

      {parts && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-gray-500"><th className="py-1">Name</th><th>Email</th><th>City</th><th>State</th><th>Status</th></tr></thead>
            <tbody>{parts.map((p) => <tr key={p.id} className="border-b"><td className="py-1">{p.name}</td><td>{p.email}</td><td>{p.city}</td><td>{p.state}</td><td>{p.status}</td></tr>)}</tbody>
          </table>
          {parts.length === 0 && <p className="py-2 text-sm text-gray-500">No participants yet.</p>}
        </div>
      )}
    </section>
  );
}
