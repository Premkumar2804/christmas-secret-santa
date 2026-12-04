"use client";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

interface ParticipantRow {
  id: string;
  name: string;
  email: string;
  city: string;
  state: string;
  status: string;
}

function ParticipantsBody({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<ParticipantRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [credEmail, setCredEmail] = useState("");
  const [credPassword, setCredPassword] = useState("");
  const [credMsg, setCredMsg] = useState<string | null>(null);
  const [credBusy, setCredBusy] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    setLoading(true);
    fetch(`/api/admin/events/${eventId}/participants`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { participants: [] }))
      .then((d) => setRows(d.participants ?? []))
      .finally(() => setLoading(false));
  }, [eventId]);

  async function saveCredentials(e: React.FormEvent) {
    e.preventDefault();
    setCredBusy(true);
    setCredMsg(null);
    const res = await fetch(`/api/admin/events/${eventId}/participants/credentials`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: credEmail.trim().toLowerCase(), password: credPassword }),
    });
    const d = await res.json().catch(() => ({}));
    setCredBusy(false);
    if (res.ok) {
      setCredMsg(`Login ${d.mode === "created" ? "created" : "updated"} for ${d.email}. They can now sign in at /login.`);
      setCredEmail("");
      setCredPassword("");
    } else {
      setCredMsg(d.error ?? "Could not save login credentials.");
    }
  }

  const filtered = rows.filter((r) =>
    [r.name, r.email, r.city, r.state].some((v) => v?.toLowerCase().includes(query.toLowerCase())),
  );

  return (
    <div className="space-y-4">
      {/* Admin: Create or Set User Email & Password */}
      <form onSubmit={saveCredentials} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Create / Set User Login (Email &amp; Password)</h2>
          <p className="text-xs text-slate-500">
            Enter a participant&apos;s email and password so they can log in directly at /login (or register on /register if new).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            placeholder="participant@company.com"
            value={credEmail}
            onChange={(e) => setCredEmail(e.target.value)}
            className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password (min 6 chars)"
            value={credPassword}
            onChange={(e) => setCredPassword(e.target.value)}
            className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            disabled={credBusy}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {credBusy ? "Saving..." : "Save Login"}
          </button>
        </div>
        {credMsg && <p className="text-xs font-medium text-emerald-700">{credMsg}</p>}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          placeholder="Search name, email, city..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
        <a
          href={`/api/admin/events/${eventId}/export?type=participants`}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
        >
          Export Participants (.xlsx)
        </a>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  Loading participants...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  No participants match.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{p.email}</td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {p.city}, {p.state}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminParticipantsPage() {
  return <AdminShell title="Participants">{({ eventId }) => <ParticipantsBody eventId={eventId} />}</AdminShell>;
}
