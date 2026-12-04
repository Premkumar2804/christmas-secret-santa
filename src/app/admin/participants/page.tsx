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

  useEffect(() => {
    if (!eventId) return;
    setLoading(true);
    fetch(`/api/admin/events/${eventId}/participants`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { participants: [] }))
      .then((d) => setRows(d.participants ?? []))
      .finally(() => setLoading(false));
  }, [eventId]);

  const filtered = rows.filter((r) =>
    [r.name, r.email, r.city, r.state].some((v) => v?.toLowerCase().includes(query.toLowerCase())),
  );

  return (
    <div className="space-y-4">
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
